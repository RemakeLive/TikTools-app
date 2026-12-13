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
    let (status, html) = if request[..len].starts_with(b"GET / HTTP/1.") {
        ("200 OK", SHELL)
    } else {
        ("404 Not Found", "")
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
    deadline: Instant,
    result: Option<String>,
}

impl ApplicationHandler<DesktopEvent> for ProbeDriver {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        self.app.resumed(event_loop);
    }

    fn window_event(&mut self, event_loop: &ActiveEventLoop, id: WindowId, event: WindowEvent) {
        self.app.window_event(event_loop, id, event);
    }

    fn user_event(&mut self, event_loop: &ActiveEventLoop, event: DesktopEvent) {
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
        self.app.about_to_wait(event_loop);
        if self.result.is_none() && Instant::now() >= self.deadline {
            self.result = Some("native iframe broker deadline exceeded".to_owned());
            event_loop.exit();
        }
        event_loop.set_control_flow(ControlFlow::WaitUntil(
            Instant::now() + Duration::from_millis(25),
        ));
    }
}

#[test]
#[ignore = "requires a native WebView, disposable TIKTOOLS_HOME and a self-bundled SDK"]
fn inline_broker_accepts_the_owned_native_dev_parent() {
    let home = std::path::PathBuf::from(
        std::env::var_os("TIKTOOLS_HOME").expect("smoke requires an isolated TIKTOOLS_HOME"),
    );
    let home = home.canonicalize().unwrap();
    let temp = std::env::temp_dir().canonicalize().unwrap();
    assert!(home != temp && home.starts_with(&temp));
    assert!(
        fs::read_dir(&home).unwrap().next().is_none(),
        "smoke home must be empty"
    );
    let bundle = std::path::PathBuf::from(
        std::env::var_os("TIKTOOLS_TEST_BUNDLED_PLUGIN_UI")
            .expect("build the self-bundled SDK fixture before running this smoke"),
    );
    #[cfg(target_os = "windows")]
    std::env::set_var(
        "TIKTOOLS_IPC_NAME",
        format!("tiktools-native-dev-smoke-{}", std::process::id()),
    );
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
        deadline: Instant::now() + Duration::from_secs(25),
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
