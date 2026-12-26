//! Small, opt-in real-Wry probe of the production desktop asset responder.
//! Use a disposable profile and a bundle made from the exact pinned SDK.
use super::{DesktopApp, DesktopCommand, DesktopEvent};
use std::{
    fs,
    path::Path,
    sync::Arc,
    time::{Duration, Instant},
};
use tiktools_core::{ipc::IpcRouter, AppCore};
use tiktools_plugin_loader::{PluginManager, PluginRoot, PluginSource};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};
use winit::{
    application::ApplicationHandler,
    event::WindowEvent,
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    window::WindowId,
};

const SHELL: &str = include_str!("../../../../../tests/fixtures/native-dev-broker/shell.html");
const ENTRY: &str = include_str!("../../../../../tests/fixtures/native-dev-broker/index.html");
const BOOTSTRAP: &str =
    include_str!("../../../../../tests/fixtures/native-dev-broker/bootstrap.js");
const PROBE: &str = include_str!("../../../../../tests/fixtures/native-dev-broker/probe.mjs");
const MANIFEST: &str = r#"{
  "schemaVersion": 3,
  "id": "native_dev_probe", "name": "Native dev broker test", "version": "1.0.0",
  "runtime": "declarative", "capabilities": [], "permissions": [], "actionTypes": [],
  "ui": {
    "apiVersion": 1, "mode": "webview", "entry": "ui/index.html",
    "pages": [{ "id": "main", "title": { "default": "Main" } }]
  }
}"#;

async fn serve_shell(mut stream: TcpStream) -> std::io::Result<()> {
    let mut request = [0; 4096];
    let mut len = 0;
    // Header-only GET, bounded even if the browser sends fragmented TCP.
    while len < request.len() && !request[..len].windows(4).any(|part| part == b"\r\n\r\n") {
        let read = stream.read(&mut request[len..]).await?;
        if read == 0 {
            return Ok(());
        }
        len += read;
    }
    let line = request[..len]
        .split(|byte| *byte == b'\r')
        .next()
        .unwrap_or_default();
    let mut parts = line.split(|byte| *byte == b' ');
    let method = parts.next().unwrap_or_default();
    let path = if method == b"GET" {
        parts.next().unwrap_or_default()
    } else {
        b""
    };
    let (status, html) = match path {
        b"/" => {
            eprintln!("native broker: shell HTTP served");
            #[cfg(target_os = "windows")]
            let origin = "http://tiktools-plugin.app";
            #[cfg(target_os = "linux")]
            let origin = "tiktools-plugin://app";
            ("200 OK", SHELL.replace("__NATIVE_PLUGIN_ORIGIN__", origin))
        }
        b"/__probe/shell-running"
        | b"/__probe/shell-no-ipc"
        | b"/__probe/shell-script-error"
        | b"/__probe/frame-loaded"
        | b"/__probe/frame-script-running"
        | b"/__probe/frame-boot-error"
        | b"/__probe/modules-loaded"
        | b"/__probe/descriptor-loaded"
        | b"/__probe/descriptor-error"
        | b"/__probe/subscribe-request"
        | b"/__probe/settings-request"
        | b"/__probe/snapshot-request"
        | b"/__probe/first-frame-passed"
        | b"/__probe/second-frame-passed"
        | b"/__probe/fixture-failed"
        | b"/__probe/topic-registry-not-shared" => {
            eprintln!(
                "native broker browser phase: {}",
                String::from_utf8_lossy(path)
            );
            ("204 No Content", String::new())
        }
        _ => ("404 Not Found", String::new()),
    };
    stream
        .write_all(
            format!(
                "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
                html.len()
            )
            .as_bytes(),
        )
        .await?;
    stream.shutdown().await
}

fn stage_fixture(root: &Path, bundle: &Path) -> Arc<PluginManager> {
    let plugin = root.join("native_dev_probe");
    let ui = plugin.join("ui");
    fs::create_dir_all(&ui).unwrap();
    fs::write(plugin.join("plugin.json"), MANIFEST).unwrap();
    fs::write(ui.join("index.html"), ENTRY).unwrap();
    fs::write(ui.join("bootstrap.js"), BOOTSTRAP).unwrap();
    fs::write(ui.join("probe.mjs"), PROBE).unwrap();
    assert!(
        fs::copy(bundle, ui.join("bundled.mjs")).unwrap() > 0,
        "self-bundled plugin UI is empty"
    );

    let manager = PluginManager::new(vec![PluginRoot {
        path: root.to_path_buf(),
        source: PluginSource::Development,
    }]);
    manager.scan().unwrap();
    Arc::new(manager)
}

struct ProbeDriver {
    app: DesktopApp,
    started: Instant,
    broker_deadline: Option<Instant>,
    result: Option<String>,
}

impl ApplicationHandler<DesktopEvent> for ProbeDriver {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        self.app.resumed(event_loop);
        // WebView2 creation can block the event loop on a cold profile.
        // Measure that phase separately. A later resume must never reset
        // the deadline for navigation, IPC and both frame handshakes.
        if self.broker_deadline.is_none() {
            if self.app.webview.is_none() {
                self.result = Some("native broker: WebView creation failed".into());
                event_loop.exit();
                return;
            }
            let ready = Instant::now();
            eprintln!(
                "native broker: WebView created after {:?}",
                ready - self.started
            );
            self.broker_deadline = Some(ready + Duration::from_secs(25));
        }
    }

    fn window_event(&mut self, event_loop: &ActiveEventLoop, id: WindowId, event: WindowEvent) {
        self.app.window_event(event_loop, id, event);
    }

    fn user_event(&mut self, event_loop: &ActiveEventLoop, event: DesktopEvent) {
        if matches!(
            &event,
            DesktopEvent::Command(DesktopCommand::FrontendReady { .. })
        ) {
            eprintln!("native broker: main frontend IPC ready");
        }
        if let DesktopEvent::Command(DesktopCommand::AdmittedCommand { command, .. }) = &event {
            if let DesktopCommand::OpenPluginUi { plugin_id, page_id } = command.as_ref() {
                if plugin_id == "native_dev_broker_smoke" {
                    self.result = Some(page_id.clone());
                    self.app
                        .user_event(event_loop, DesktopEvent::Command(DesktopCommand::Quit));
                    return;
                }
            }
        }
        self.app.user_event(event_loop, event);
    }

    fn about_to_wait(&mut self, event_loop: &ActiveEventLoop) {
        if self.result.is_none()
            && self
                .broker_deadline
                .is_some_and(|deadline| Instant::now() >= deadline)
        {
            let url = self.app.webview.as_ref().and_then(|view| view.url().ok());
            self.result = Some(format!(
                "native iframe broker deadline exceeded (main url {url:?}, ready {})",
                self.app.page_ready,
            ));
            event_loop.exit();
            return;
        }
        self.app.about_to_wait(event_loop);
        event_loop.set_control_flow(ControlFlow::WaitUntil(
            Instant::now() + Duration::from_millis(25),
        ));
    }
}

#[test]
#[ignore = "requires a native WebView and a self-bundled SDK"]
fn inline_broker_accepts_the_owned_native_dev_parent() {
    // Allocate the profile after Cargo selects the actual temp directory.
    // TIKTOOLS_HOME supplied by the launcher is never used by this smoke.
    let profile = tempfile::Builder::new()
        .prefix("tk-native-broker-")
        .tempdir()
        .unwrap();
    let home = profile.path();
    std::env::set_var("TIKTOOLS_HOME", home);
    std::env::set_var("TIKTOOLS_PLUGIN_DATA_DIR", home.join("plugin-data"));
    let subscriber = tracing_subscriber::fmt()
        .without_time()
        .with_writer(std::io::stderr)
        .with_env_filter("tiktools_desktop=debug")
        .finish();
    let _tracing = tracing::subscriber::set_default(subscriber);
    let bundle = std::path::PathBuf::from(
        std::env::var_os("TIKTOOLS_TEST_BUNDLED_PLUGIN_UI")
            .expect("build the self-bundled SDK fixture before running this smoke"),
    );
    #[cfg(target_os = "windows")]
    {
        std::env::set_var(
            "TIKTOOLS_IPC_NAME",
            format!("tiktools-native-dev-smoke-{}", std::process::id()),
        );
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", home.join("webview2"));
    }
    #[cfg(target_os = "linux")]
    {
        std::env::set_var("XDG_CACHE_HOME", home.join("cache"));
        std::env::set_var("XDG_CONFIG_HOME", home.join("config"));
        std::env::set_var("XDG_DATA_HOME", home.join("xdg-data"));
    }
    let plugin_root = home.join("native-dev-fixtures");
    let manager = stage_fixture(&plugin_root, &bundle);

    tiktools_tls::ensure_default_crypto_provider();
    crate::platform::initialize().unwrap();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .unwrap();
    let listener = runtime.block_on(TcpListener::bind("127.0.0.1:0")).unwrap();
    let frontend = crate::webview::FrontendSource::DevelopmentServer(
        format!("http://{}/", listener.local_addr().unwrap())
            .parse()
            .unwrap(),
    );
    let server = runtime.spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            let _ = tokio::time::timeout(Duration::from_secs(1), serve_shell(stream)).await;
        }
    });
    let mut builder = EventLoop::<DesktopEvent>::with_user_event();
    #[cfg(target_os = "linux")]
    {
        use winit::platform::x11::EventLoopBuilderExtX11;
        builder.with_any_thread(true);
    }
    #[cfg(target_os = "windows")]
    {
        use winit::platform::windows::EventLoopBuilderExtWindows;
        builder.with_any_thread(true);
    }
    crate::platform::configure_event_loop(&mut builder);
    let event_loop = builder.build().unwrap();
    let proxy = event_loop.create_proxy();
    let emitter = crate::event::shared_emitter(proxy.clone());
    let mut paths = tiktools_core::paths::AppPaths::from_environment();
    paths.data = home.join("data");
    paths.plugins = home.join("plugins");
    paths.plugin_data = home.join("plugin-data");
    paths.logs = home.join("logs");
    paths.temp = home.join("temp");
    paths.builtin_plugins = home.join("no-builtins");
    paths.development_plugins = Some(plugin_root);
    let mut core = AppCore::with_paths(
        emitter.clone(),
        Arc::new(tiktools_core::NoopMediaHost),
        paths,
    );
    core.plugins = manager;
    let core = Arc::new(core);
    assert!(core.plugin_ui_assets("native_dev_probe").is_ok());
    let router = Arc::new(IpcRouter::new(core.clone()));
    let app = DesktopApp::new(
        core,
        router,
        frontend,
        runtime.handle().clone(),
        proxy,
        home.join("native-dev-smoke.log"),
        emitter,
    );
    let mut driver = ProbeDriver {
        app,
        started: Instant::now(),
        broker_deadline: None,
        result: None,
    };
    event_loop.run_app(&mut driver).unwrap();
    server.abort();
    assert_eq!(driver.result.as_deref(), Some("passed"));
    #[cfg(target_os = "linux")]
    println!("NATIVE_INLINE_BROKER_OK WebKitGTK");
    #[cfg(target_os = "windows")]
    println!("NATIVE_INLINE_BROKER_OK WebView2");
}
