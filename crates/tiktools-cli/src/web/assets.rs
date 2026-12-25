use super::{
    header, json, App, Arc, Body, ControlClient, HeaderMap, HeaderValue, IntoResponse, Path,
    PathBuf, Request, Response, State, StatusCode, PAIR_PAGE,
};
use tiktools_core::paths::is_manager_asset_path;
use tiktools_core::plugin_ui_resources::{
    plugin_ui_module_bytes, BROKER_CLIENT_BYTES, VUE_RUNTIME_BYTES,
};

pub(super) async fn asset(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    request: Request,
) -> Response {
    if request.uri().path().starts_with("/__plugins/") {
        return plugin_asset(app, headers, request).await;
    }
    let raw = request.uri().path();
    let relative = Path::new(raw.trim_start_matches('/'));
    if is_manager_asset_path(relative) {
        return StatusCode::NOT_FOUND.into_response();
    }
    if is_host_resource_path(request.uri().path()) {
        // Opaque frames must use the same asset-only prefix as package files.
        return StatusCode::FORBIDDEN.into_response();
    }
    let Some(asset_token) = app.authorized_asset_token(&headers) else {
        return (
            [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
            PAIR_PAGE,
        )
            .into_response();
    };
    // URL decoding is deliberately disallowed for static paths in the first adapter.
    if raw.contains('%') || raw.contains('\\') || raw.split('/').any(|part| part == "..") {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let path = if raw == "/" {
        app.root.join("index.html")
    } else {
        app.root.join(relative)
    };
    let path = match tokio::fs::canonicalize(path).await {
        Ok(path) if path.starts_with(&app.root) && path.is_file() => path,
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    if path
        .strip_prefix(&app.root)
        .is_ok_and(is_manager_asset_path)
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    let mime = match path.extension().and_then(|ext| ext.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript",
        "css" => "text/css",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    };
    if !matches!(tokio::fs::metadata(&path).await, Ok(meta) if meta.len() <= 32 * 1024 * 1024) {
        return StatusCode::NOT_FOUND.into_response();
    }
    if path == app.root.join("index.html") {
        return match tokio::fs::read_to_string(path).await {
            Ok(html) => (
                [(header::CONTENT_TYPE, mime)],
                html.replacen(
                    "<head>",
                    &format!("<head><meta name=\"tiktools-transport\" content=\"local-web\"><meta name=\"tiktools-plugin-assets\" content=\"/__plugins/{}/\">", asset_token),
                    1,
                ),
            )
                .into_response(),
            Err(_) => StatusCode::NOT_FOUND.into_response(),
        };
    }
    match tokio::fs::read(path).await {
        Ok(bytes) if bytes.len() <= 32 * 1024 * 1024 => {
            ([(header::CONTENT_TYPE, mime)], Body::from(bytes)).into_response()
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

// The opaque iframe receives an asset-only random prefix, never the HTTP session
// cookie. This lets module requests omit credentials while the broker remains
// its only way to request control operations. Tokens expire with the session.
/// Resolves `file` inside a plugin's asset root, or `None` when it is
/// missing, not a regular file, or escapes the root (including through
/// symlinks). Both sides are canonicalized: comparing a canonical file
/// against a raw root fails for Windows `\\?\` paths and for data
/// directories reached through a symlink.
pub(super) async fn resolve_plugin_asset(root: &Path, file: &str) -> Option<PathBuf> {
    let root = tokio::fs::canonicalize(root).await.ok()?;
    let path = tokio::fs::canonicalize(root.join(file)).await.ok()?;
    (path.starts_with(&root) && path.is_file()).then_some(path)
}

fn plugin_mime(path: &Path) -> &'static str {
    match path.extension().and_then(|ext| ext.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        _ => "application/octet-stream",
    }
}

/// Plugin asset responses carry `Access-Control-Allow-Origin: *` like the
/// desktop asset server: sandboxed plugin frames have an opaque (`null`)
/// origin, and strict engines CORS-check their subresource loads. The
/// unguessable asset-token prefix plus the session check in `plugin_asset`
/// are what keep other origins out, not this header.
pub(super) fn plugin_response(status: StatusCode, mime: &'static str, body: Vec<u8>) -> Response {
    let mut response = (status, Body::from(body)).into_response();
    let headers = response.headers_mut();
    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(mime));
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(super::LOCAL_WEB_PLUGIN_CONTENT_SECURITY_POLICY),
    );
    response
}

fn plugin_error(status: StatusCode, message: &str) -> Response {
    plugin_response(
        status,
        "text/plain; charset=utf-8",
        message.as_bytes().to_vec(),
    )
}

/// Resolves one `__tiktools/` host resource to `(mime, bytes)`: the embedded
/// Vue runtime, broker client and plugin-ui modules first, then the plugin's
/// compiled artifacts (`sfc/**`, scoped styles) inside its style cache. This
/// mirrors `serve_host_resource` in the desktop asset server so dev plugin
/// pages load identically over local-web.
pub(super) async fn host_resource_bytes(
    relative: &str,
    style_cache: &Path,
) -> Option<(&'static str, Vec<u8>)> {
    if relative == "vue.js" {
        return Some(("text/javascript; charset=utf-8", VUE_RUNTIME_BYTES.to_vec()));
    }
    if relative == "broker.js" {
        return Some((
            "text/javascript; charset=utf-8",
            BROKER_CLIENT_BYTES.to_vec(),
        ));
    }
    if let Some(bytes) = plugin_ui_module_bytes(Path::new(relative)) {
        let mime = if relative.ends_with(".css") {
            "text/css; charset=utf-8"
        } else {
            "text/javascript; charset=utf-8"
        };
        return Some((mime, bytes.to_vec()));
    }
    let canonical = resolve_plugin_asset(style_cache, relative).await?;
    if !matches!(tokio::fs::metadata(&canonical).await, Ok(meta) if meta.len() <= 8 * 1024 * 1024) {
        return None;
    }
    let mime = plugin_mime(&canonical);
    let bytes = tokio::fs::read(canonical).await.ok()?;
    Some((mime, bytes))
}

fn plugin_session_valid(app: &App, headers: &HeaderMap, token: &str) -> bool {
    if headers
        .get(header::ORIGIN)
        .is_some_and(|value| value != "null" && value != app.origin.as_str())
    {
        return false;
    }
    app.auth.lock().is_ok_and(|auth| {
        auth.sessions
            .iter()
            .any(|session| session.alive() && super::token_matches(token, &session.asset_token))
    })
}

/// Whether `path` is a host-resource request (`/<plugin-id>/__tiktools/<rest>`),
/// the shape compiled plugin pages use for their import map in every
/// transport. The browser adapter rejects this unprefixed form.
pub(super) fn is_host_resource_path(path: &str) -> bool {
    let mut segments = path.split('/').filter(|segment| !segment.is_empty());
    let Some(id) = segments.next() else {
        return false;
    };
    if id.len() > 128
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))
    {
        return false;
    }
    if segments.next() != Some("__tiktools") {
        return false;
    }
    let rest: Vec<&str> = segments.collect();
    !rest.is_empty()
        && rest
            .iter()
            .all(|segment| *segment != "." && *segment != "..")
}

// Scope root-relative import maps and JS/CSS references to the same
// asset-only capability. Leave relative and already scoped URLs alone.
fn scoped_document(bytes: Vec<u8>, id: &str, prefix: &str) -> Vec<u8> {
    let Ok(document) = std::str::from_utf8(&bytes) else {
        return bytes;
    };
    let path = format!("/{id}/__tiktools/");
    let mut scoped = String::new();
    let mut start = 0;
    for (offset, _) in document.match_indices(&path) {
        let before = document[..offset].trim_end();
        if !before.ends_with(['"', '\'', '`', '(', '=']) {
            continue;
        }
        scoped.push_str(&document[start..offset]);
        scoped.push_str(prefix.trim_end_matches('/'));
        start = offset;
    }
    if start == 0 {
        return bytes;
    }
    scoped.push_str(&document[start..]);
    scoped.into_bytes()
}

async fn plugin_asset(app: Arc<App>, headers: HeaderMap, request: Request) -> Response {
    let Some((token, rest)) = request
        .uri()
        .path()
        .strip_prefix("/__plugins/")
        .and_then(|path| path.split_once('/'))
    else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if !plugin_session_valid(&app, &headers, token) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let prefix = format!("/__plugins/{token}/");
    let Some((id, file)) = rest.split_once('/') else {
        return plugin_error(StatusCode::BAD_REQUEST, "invalid plugin asset path");
    };
    if id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))
        || file.is_empty()
        || file.contains('%')
        || file.contains('\\')
        || file
            .split('/')
            .any(|part| part.is_empty() || part == "." || part == "..")
    {
        return plugin_error(StatusCode::BAD_REQUEST, "invalid plugin asset path");
    }
    let client = match ControlClient::connect().await {
        Ok(client) => client,
        Err(_) => {
            return plugin_error(StatusCode::SERVICE_UNAVAILABLE, "plugin assets unavailable")
        }
    };
    let assets: tiktools_control_api::modules::plugins::PluginUiAssetsResult = match client
        .call("plugins.ui.assets", json!({"pluginId":id}))
        .await
    {
        Ok(assets) => assets,
        Err(_) => return plugin_error(StatusCode::NOT_FOUND, "plugin UI not found"),
    };
    serve_plugin_file(
        id,
        file,
        &prefix,
        Path::new(&assets.asset_root),
        Path::new(&assets.style_cache),
    )
    .await
}

async fn serve_plugin_file(
    id: &str,
    file: &str,
    prefix: &str,
    root: &Path,
    cache: &Path,
) -> Response {
    let (mime, bytes) = if let Some(relative) = file.strip_prefix("__tiktools/") {
        let Some(resource) = host_resource_bytes(relative, cache).await else {
            return plugin_error(StatusCode::NOT_FOUND, "plugin host resource not found");
        };
        resource
    } else {
        let Some(canonical) = resolve_plugin_asset(root, file).await else {
            return plugin_error(StatusCode::NOT_FOUND, "plugin asset not found");
        };
        if !matches!(tokio::fs::metadata(&canonical).await, Ok(meta) if meta.len() <= 8 * 1024 * 1024)
        {
            return plugin_error(StatusCode::NOT_FOUND, "plugin asset not found");
        }
        let Ok(bytes) = tokio::fs::read(&canonical).await else {
            return plugin_error(StatusCode::NOT_FOUND, "plugin asset not found");
        };
        (plugin_mime(&canonical), bytes)
    };
    let bytes = if mime.starts_with("text/") {
        scoped_document(bytes, id, prefix)
    } else {
        bytes
    };
    plugin_response(StatusCode::OK, mime, bytes)
}

#[test]
fn import_maps_keep_the_plugin_asset_prefix() {
    let page = r#"<script type="importmap">{"imports":{"vue":"/demo/__tiktools/vue.js"}}</script><link href='/demo/__tiktools/style.css'>"#;
    let bytes = scoped_document(page.as_bytes().to_vec(), "demo", "/__plugins/test/");
    let html = String::from_utf8(bytes).unwrap();
    assert_eq!(html.matches("/__plugins/test/demo/__tiktools/").count(), 2);
    assert_eq!(
        scoped_document(html.as_bytes().to_vec(), "demo", "/__plugins/test/"),
        html.as_bytes()
    );
}

#[tokio::test]
async fn package_and_cached_dependencies_keep_the_session_prefix() {
    let root = tempfile::tempdir().unwrap();
    let cache = tempfile::tempdir().unwrap();
    for (file, source) in [
        (
            "index.html",
            "<script src='/demo/__tiktools/main.js'></script>",
        ),
        ("__tiktools/main.js", "import '/demo/__tiktools/broker.js'"),
        ("theme.css", "@import url(/demo/__tiktools/theme.css)"),
    ] {
        let path = match file.strip_prefix("__tiktools/") {
            Some(name) => cache.path().join(name),
            None => root.path().join(file),
        };
        std::fs::write(path, source).unwrap();
        let response =
            serve_plugin_file("demo", file, "/__plugins/test/", root.path(), cache.path()).await;
        assert_eq!(response.status(), StatusCode::OK);
        let body = axum::body::to_bytes(response.into_body(), 4096)
            .await
            .unwrap();
        assert_eq!(body, source.replace("/demo/", "/__plugins/test/demo/"));
    }
}

#[tokio::test]
async fn pairing_again_does_not_restore_a_previous_asset_token() {
    use super::{pair, Json};
    let app = super::tests::state(PathBuf::new());
    let mut headers = HeaderMap::new();
    headers.insert(header::ORIGIN, HeaderValue::from_static("null"));
    let mut origin = HeaderMap::new();
    origin.insert(header::ORIGIN, app.origin.parse().unwrap());
    let mut old = String::new();
    for code in ["012345", "654321"] {
        let response = pair(
            State(app.clone()),
            origin.clone(),
            Json(json!({"code":code})),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);
        let token = app.auth.lock().unwrap().sessions[0].asset_token.clone();
        assert!(plugin_session_valid(&app, &headers, &token));
        if code == "012345" {
            old = token;
            let mut auth = app.auth.lock().unwrap();
            auth.clear_sessions();
            auth.pairing = Some("654321".into());
        }
    }
    let request = Request::builder()
        .uri(format!("/__plugins/{old}/demo/__tiktools/broker.js"))
        .body(Body::empty())
        .unwrap();
    let response = asset(State(app), headers, request).await;
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    assert!(!response
        .headers()
        .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN));
}
