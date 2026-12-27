//! Per-user single-instance coordination.
//!
//! The primary process owns an OS-backed object for its lifetime. A secondary
//! launch sends the one supported activation command and exits before any
//! desktop services are assembled.

use crate::event::CoalescedSignals;
use std::{io, sync::Arc, thread};

use remakelive_webview::windowing::event_loop::EventLoopProxy;

use crate::event::{DesktopCommand, DesktopEvent};

#[cfg(unix)]
const ACTIVATION_MESSAGE: &[u8] = b"SHOW\n";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstanceRole {
    Secondary,
}

pub struct InstanceGuard {
    platform: platform::PlatformGuard,
}

impl InstanceGuard {
    pub fn start_listener(&mut self, proxy: EventLoopProxy<DesktopEvent>) {
        self.platform.start_listener(proxy);
    }
}

pub fn acquire() -> io::Result<Result<InstanceGuard, InstanceRole>> {
    platform::acquire()
}

#[cfg(unix)]
mod platform {
    use super::{
        io, thread, Arc, CoalescedSignals, DesktopCommand, DesktopEvent, EventLoopProxy,
        InstanceGuard, InstanceRole, ACTIVATION_MESSAGE,
    };
    use std::{
        fs,
        io::{Read, Write},
        os::unix::{
            fs::{DirBuilderExt, FileTypeExt, MetadataExt, PermissionsExt},
            net::UnixListener,
        },
        path::PathBuf,
        time::Duration,
    };

    pub struct PlatformGuard {
        socket_path: PathBuf,
        listener: Option<UnixListener>,
        _ownership: fs::File,
        stop: Arc<std::sync::atomic::AtomicBool>,
        thread: Option<thread::JoinHandle<()>>,
    }

    pub fn acquire() -> io::Result<Result<InstanceGuard, InstanceRole>> {
        let uid = rustix::process::geteuid().as_raw();
        // Skip paths that exceed the platform's Unix socket address limit.
        // Never bind directly in a shared temporary directory.
        let root = [
            std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from),
            Some(PathBuf::from(format!("/run/user/{uid}"))),
            std::env::home_dir(),
            Some(std::env::temp_dir()),
        ]
        .into_iter()
        .flatten()
        .find(|root| {
            root.is_absolute()
                && fs::metadata(root).is_ok_and(|meta| {
                    meta.is_dir() && meta.uid() == uid && meta.mode() & 0o022 == 0
                })
                && std::os::unix::net::SocketAddr::from_pathname(
                    root.join(".tiktools-desktop/activation.sock"),
                )
                .is_ok()
        })
        .ok_or_else(|| io::Error::other("no private desktop runtime directory"))?;
        acquire_in(root, uid)
    }

    fn private_directory(path: &std::path::Path, uid: u32) -> bool {
        fs::symlink_metadata(path)
            .is_ok_and(|meta| meta.is_dir() && meta.uid() == uid && meta.mode() & 0o077 == 0)
    }

    fn acquire_in(root: PathBuf, uid: u32) -> io::Result<Result<InstanceGuard, InstanceRole>> {
        let parent = fs::metadata(&root)?;
        if !root.is_absolute() || parent.uid() != uid || parent.mode() & 0o022 != 0 {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let directory = root.join(".tiktools-desktop");
        match fs::DirBuilder::new().mode(0o700).create(&directory) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
        if !private_directory(&directory, uid) {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let socket_path = directory.join("activation.sock");
        // Serialize stale socket cleanup with the primary's entire lifetime.
        // The lock file stays in the private directory across restarts.
        let ownership = fs::File::options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(directory.join("instance.lock"))?;
        match ownership.try_lock() {
            Ok(()) => {}
            Err(fs::TryLockError::WouldBlock) => {
                if notify_existing(&socket_path)? {
                    return Ok(Err(InstanceRole::Secondary));
                }
                ownership.try_lock()?;
            }
            Err(fs::TryLockError::Error(error)) => return Err(error),
        }
        match fs::symlink_metadata(&socket_path) {
            Ok(meta) if meta.file_type().is_socket() && meta.uid() == uid => {
                fs::remove_file(&socket_path)?
            }
            Ok(_) => return Err(io::ErrorKind::PermissionDenied.into()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => return Err(error),
        }
        let listener = UnixListener::bind(&socket_path)?;
        fs::set_permissions(&socket_path, fs::Permissions::from_mode(0o600))?;
        Ok(Ok(InstanceGuard {
            platform: PlatformGuard {
                socket_path,
                listener: Some(listener),
                _ownership: ownership,
                stop: Arc::new(std::sync::atomic::AtomicBool::new(false)),
                thread: None,
            },
        }))
    }

    #[test]
    fn activation_uses_a_private_directory_and_rejects_untrusted_entries() {
        let root = tempfile::tempdir().unwrap();
        fs::set_permissions(root.path(), fs::Permissions::from_mode(0o700)).unwrap();
        let uid = rustix::process::geteuid().as_raw();
        let path = root.path().join(".tiktools-desktop");
        let legacy = root.path().join("tiktools-desktop-user.sock");
        let _other = UnixListener::bind(&legacy).unwrap();
        let acquire = || acquire_in(root.path().into(), uid);
        let primary = acquire().unwrap().unwrap();
        assert_eq!(fs::metadata(&path).unwrap().mode() & 0o777, 0o700);
        let socket = path.join("activation.sock");
        assert_eq!(fs::metadata(&socket).unwrap().mode() & 0o777, 0o600);
        assert!(matches!(acquire(), Ok(Err(InstanceRole::Secondary))));
        drop(primary);
        drop(UnixListener::bind(&socket).unwrap());
        drop(acquire().unwrap().unwrap());
        std::os::unix::fs::symlink(&legacy, &socket).unwrap();
        assert!(acquire().is_err());
        assert!(socket.is_symlink());
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        assert!(acquire().is_err());
    }

    fn notify_existing(path: &PathBuf) -> io::Result<bool> {
        for _ in 0..20 {
            match std::os::unix::net::UnixStream::connect(path) {
                Ok(mut stream) => return stream.write_all(ACTIVATION_MESSAGE).map(|_| true),
                Err(error)
                    if matches!(
                        error.kind(),
                        io::ErrorKind::ConnectionRefused | io::ErrorKind::NotFound
                    ) =>
                {
                    thread::sleep(Duration::from_millis(25))
                }
                Err(error) => return Err(error),
            }
        }
        Ok(false)
    }

    impl PlatformGuard {
        pub(super) fn start_listener(&mut self, proxy: EventLoopProxy<DesktopEvent>) {
            let Some(listener) = self.listener.take() else {
                return;
            };
            let stop = Arc::clone(&self.stop);
            self.thread = thread::Builder::new()
                .name("tiktools-single-instance".to_owned())
                .spawn(move || {
                    while !stop.load(std::sync::atomic::Ordering::Acquire) {
                        match listener.accept() {
                            Ok((mut stream, _)) => {
                                let mut message = [0_u8; ACTIVATION_MESSAGE.len()];
                                if stream.read_exact(&mut message).is_ok()
                                    && is_activation_message(&message)
                                    && !stop.load(std::sync::atomic::Ordering::Acquire)
                                {
                                    let _ = proxy.send_coalesced(DesktopEvent::Command(
                                        DesktopCommand::ShowWindow,
                                    ));
                                }
                            }
                            Err(error) => {
                                tracing::debug!(%error, "single-instance listener stopped");
                                break;
                            }
                        }
                    }
                })
                .ok();
        }

        fn wake(&self) {
            let _ = std::os::unix::net::UnixStream::connect(&self.socket_path);
        }
    }

    pub(super) fn is_activation_message(message: &[u8]) -> bool {
        message == ACTIVATION_MESSAGE
    }

    impl Drop for PlatformGuard {
        fn drop(&mut self) {
            self.stop.store(true, std::sync::atomic::Ordering::Release);
            self.wake();
            if let Some(thread) = self.thread.take() {
                let _ = thread.join();
            }
            let _ = fs::remove_file(&self.socket_path);
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::platform::is_activation_message;

    #[test]
    fn activation_protocol_accepts_only_show() {
        assert!(is_activation_message(b"SHOW\n"));
        assert!(!is_activation_message(b"QUIT\n"));
        assert!(!is_activation_message(b"SHOW"));
    }
}

#[cfg(windows)]
mod platform {
    use super::{
        io, thread, Arc, CoalescedSignals, DesktopCommand, DesktopEvent, EventLoopProxy,
        InstanceGuard, InstanceRole,
    };
    use std::{ptr, time::Duration};
    use windows_sys::Win32::{
        Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, WAIT_OBJECT_0},
        System::Threading::{
            CreateEventW, CreateMutexW, OpenEventW, SetEvent, WaitForSingleObject,
            EVENT_MODIFY_STATE,
        },
    };

    const WAIT_TIMEOUT_MS: u32 = 100;
    const MUTEX_NAME: &str = "Local\\TikToolsDesktop.SingleInstance";
    const EVENT_NAME: &str = "Local\\TikToolsDesktop.Activate";

    pub struct PlatformGuard {
        mutex: usize,
        event: usize,
        stop: Arc<std::sync::atomic::AtomicBool>,
        thread: Option<thread::JoinHandle<()>>,
    }

    pub fn acquire() -> io::Result<Result<InstanceGuard, InstanceRole>> {
        let mutex_name = wide(MUTEX_NAME);
        let mutex = unsafe { CreateMutexW(ptr::null(), 1, mutex_name.as_ptr()) };
        if mutex.is_null() {
            return Err(io::Error::last_os_error());
        }
        if unsafe { GetLastError() } == ERROR_ALREADY_EXISTS {
            unsafe { CloseHandle(mutex) };
            notify_existing();
            return Ok(Err(InstanceRole::Secondary));
        }

        let event_name = wide(EVENT_NAME);
        let event = unsafe { CreateEventW(ptr::null(), 0, 0, event_name.as_ptr()) };
        if event.is_null() {
            unsafe { CloseHandle(mutex) };
            return Err(io::Error::last_os_error());
        }
        Ok(Ok(InstanceGuard {
            platform: PlatformGuard {
                mutex: mutex as usize,
                event: event as usize,
                stop: Arc::new(std::sync::atomic::AtomicBool::new(false)),
                thread: None,
            },
        }))
    }

    fn notify_existing() {
        let name = wide(EVENT_NAME);
        for _ in 0..20 {
            let event = unsafe { OpenEventW(EVENT_MODIFY_STATE, 0, name.as_ptr()) };
            if !event.is_null() {
                unsafe {
                    let _ = SetEvent(event);
                    CloseHandle(event);
                }
                return;
            }
            thread::sleep(Duration::from_millis(25));
        }
    }

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    impl PlatformGuard {
        pub(super) fn start_listener(&mut self, proxy: EventLoopProxy<DesktopEvent>) {
            let event = self.event;
            let stop = Arc::clone(&self.stop);
            self.thread = thread::Builder::new()
                .name("tiktools-single-instance".to_owned())
                .spawn(move || {
                    while !stop.load(std::sync::atomic::Ordering::Acquire) {
                        let signaled = unsafe {
                            WaitForSingleObject(
                                event as windows_sys::Win32::Foundation::HANDLE,
                                WAIT_TIMEOUT_MS,
                            )
                        };
                        if signaled == WAIT_OBJECT_0
                            && !stop.load(std::sync::atomic::Ordering::Acquire)
                        {
                            let _ = proxy
                                .send_coalesced(DesktopEvent::Command(DesktopCommand::ShowWindow));
                        }
                    }
                })
                .ok();
        }
    }

    impl Drop for PlatformGuard {
        fn drop(&mut self) {
            self.stop.store(true, std::sync::atomic::Ordering::Release);
            unsafe {
                let _ = SetEvent(self.event as windows_sys::Win32::Foundation::HANDLE);
            }
            if let Some(thread) = self.thread.take() {
                let _ = thread.join();
            }
            unsafe {
                CloseHandle(self.event as windows_sys::Win32::Foundation::HANDLE);
                CloseHandle(self.mutex as windows_sys::Win32::Foundation::HANDLE);
            }
        }
    }
}

#[cfg(not(any(unix, windows)))]
mod platform {
    use super::{io, DesktopEvent, EventLoopProxy, InstanceGuard, InstanceRole};

    pub struct PlatformGuard;

    pub fn acquire() -> io::Result<Result<InstanceGuard, InstanceRole>> {
        Ok(Ok(InstanceGuard {
            platform: PlatformGuard,
        }))
    }

    impl PlatformGuard {
        pub(super) fn start_listener(&mut self, _proxy: EventLoopProxy<DesktopEvent>) {}
    }
}
