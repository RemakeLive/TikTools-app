//! Persist the registry state using a write-through Windows rename.

use std::io;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows_sys::Win32::Storage::FileSystem::{
    MoveFileExW, SetFileAttributesW, FILE_ATTRIBUTE_NORMAL, MOVEFILE_REPLACE_EXISTING,
    MOVEFILE_WRITE_THROUGH,
};

pub(crate) fn persist(file: tempfile::NamedTempFile, target: &Path) -> io::Result<()> {
    let (handle, temp_path) = file.into_parts();
    drop(handle);

    // Canonicalize the parent for an absolute, verbatim path even when the
    // target does not exist yet.
    let parent = target
        .parent()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "registry path has no parent"))?
        .canonicalize()?;
    let name = target.file_name().ok_or_else(|| {
        io::Error::new(io::ErrorKind::InvalidInput, "registry path has no filename")
    })?;
    let source = wide_path(&temp_path.canonicalize()?)?;
    let destination = wide_path(&parent.join(name))?;

    // SAFETY: the paths are owned, NUL-terminated UTF-16 buffers and the
    // functions borrow them only for the duration of each call.
    unsafe {
        // NamedTempFile sets FILE_ATTRIBUTE_TEMPORARY on Windows.
        if SetFileAttributesW(source.as_ptr(), FILE_ATTRIBUTE_NORMAL) == 0 {
            return Err(io::Error::last_os_error());
        }
        if MoveFileExW(
            source.as_ptr(),
            destination.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        ) == 0
        {
            return Err(io::Error::last_os_error());
        }
    }
    Ok(())
}

fn wide_path(path: &Path) -> io::Result<Vec<u16>> {
    let mut encoded: Vec<_> = path.as_os_str().encode_wide().collect();
    if encoded.contains(&0) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "registry path contains NUL",
        ));
    }
    encoded.push(0);
    Ok(encoded)
}
