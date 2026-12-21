use super::*;
use std::os::unix::fs::PermissionsExt;

#[test]
fn restart_environment_removes_only_paths_from_the_old_mount() {
    let value = std::ffi::OsStr::new("/old/.mount_tik/usr/lib:/usr/lib:/old/.mount_tik-extra/lib");
    let cleaned = without_mount_paths(value, std::path::Path::new("/old/.mount_tik")).unwrap();
    assert_eq!(cleaned, "/usr/lib:/old/.mount_tik-extra/lib");
    assert!(without_mount_paths(
        std::ffi::OsStr::new("/old/.mount_tik/usr/lib"),
        std::path::Path::new("/old/.mount_tik")
    )
    .is_none());
}

#[test]
#[ignore = "requires a real AppImage and FUSE; set TIKTOOLS_TEST_APPIMAGE"]
fn preflight_runs_a_real_appimage() {
    let source = PathBuf::from(
        std::env::var_os("TIKTOOLS_TEST_APPIMAGE").expect("set TIKTOOLS_TEST_APPIMAGE"),
    );
    let bytes = std::fs::read(&source).unwrap();
    let root = tempfile::tempdir_in(source.parent().unwrap()).unwrap();
    let current = root.path().join("current.AppImage");
    std::fs::write(&current, b"old image").unwrap();
    assert!(preflight_appimage(&bytes, &current, "4.0.0").is_ok());
    assert!(preflight_appimage(&bytes, &current, "4.0.1").is_err());
    assert_eq!(std::fs::read(&current).unwrap(), b"old image");
}

#[test]
#[ignore = "requires a real AppImage, GUI display and FUSE; set TIKTOOLS_TEST_APPIMAGE"]
fn packager_replaces_a_running_disposable_appimage_without_touching_its_profile() {
    use std::os::unix::fs::MetadataExt;
    struct Running(std::process::Child);
    impl Drop for Running {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
    let source = PathBuf::from(
        std::env::var_os("TIKTOOLS_TEST_APPIMAGE").expect("set TIKTOOLS_TEST_APPIMAGE"),
    );
    let root = tempfile::tempdir_in(source.parent().unwrap()).unwrap();
    let image = root.path().join("TikTools.AppImage");
    let profile_root = tempfile::Builder::new()
        .prefix("tik-smoke-")
        .tempdir()
        .unwrap();
    let profile = profile_root.path().join("profile");
    let empty_plugins = root.path().join("empty-plugins");
    std::fs::create_dir_all(&profile).unwrap();
    std::fs::create_dir_all(&empty_plugins).unwrap();
    std::fs::copy(&source, &image).unwrap();
    let marker = profile.join("user-data-marker");
    std::fs::write(&marker, b"preserve").unwrap();
    let original_inode = std::fs::metadata(&image).unwrap().ino();
    let mut command = Command::new(&image);
    for (name, _) in std::env::vars_os() {
        if name.to_string_lossy().starts_with("TIKTOOLS_") {
            command.env_remove(name);
        }
    }
    let mut running = Running(
        command
            .env("TIKTOOLS_HOME", &profile)
            .env("TIKTOOLS_BUILTIN_PLUGINS_DIR", &empty_plugins)
            .env("XDG_CONFIG_HOME", root.path().join("config"))
            .env("XDG_DATA_HOME", root.path().join("data"))
            .env("XDG_CACHE_HOME", root.path().join("cache"))
            .env("XDG_STATE_HOME", root.path().join("state"))
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap(),
    );
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        assert!(
            running.0.try_wait().unwrap().is_none(),
            "AppImage exited before frontend was ready"
        );
        let log = std::fs::read_to_string(profile.join("logs/tiktools.log")).unwrap_or_default();
        if log.contains("WebView frontend-ready") {
            break;
        }
        assert!(Instant::now() < deadline, "frontend did not become ready");
        std::thread::sleep(Duration::from_millis(100));
    }
    // Test-only key; no production trust material or network is involved.
    let key_path = root.path().join("fixture.key");
    let password = "ephemeral-test-password";
    let generated = Command::new("cargo")
        .args(["packager", "signer", "generate", "--ci", "--path"])
        .arg(&key_path)
        .env("CARGO_PACKAGER_SIGN_PRIVATE_KEY_PASSWORD", password)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .unwrap();
    assert!(generated.success(), "cargo-packager signer is required");
    let private_key = std::fs::read_to_string(&key_path).unwrap();
    let public_key = std::fs::read_to_string(root.path().join("fixture.key.pub")).unwrap();
    let candidate = root.path().join("candidate.AppImage");
    std::fs::copy(&source, &candidate).unwrap();
    let sign = |path: &std::path::Path| {
        let result = Command::new("cargo")
            .args(["packager", "signer", "sign"])
            .arg(path)
            .env("CARGO_PACKAGER_SIGN_PRIVATE_KEY", &private_key)
            .env("CARGO_PACKAGER_SIGN_PRIVATE_KEY_PASSWORD", password)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .unwrap();
        assert!(result.success(), "fixture signing failed");
    };
    sign(&candidate);
    let signature = std::fs::read_to_string(root.path().join("candidate.AppImage.sig")).unwrap();
    let manifest = serde_json::json!({"version":"4.0.0", "platforms": {"linux-x86_64": {
        "url":"https://github.com/RemakeLive/TikTools-app/releases/download/v4.0.0/TikTools-4.0.0-x86_64-installer.AppImage",
        "signature":signature.trim(), "format":"appimage"
    }}}).to_string();
    let manifest_path = root.path().join("manifest.json");
    std::fs::write(&manifest_path, &manifest).unwrap();
    sign(&manifest_path);
    let manifest_signature = std::fs::read(root.path().join("manifest.json.sig")).unwrap();
    let release = crate::authenticate_manifest(
        manifest.as_bytes(),
        &manifest_signature,
        crate::Channel::Stable,
        "linux-x86_64",
        &semver::Version::parse("3.9.0").unwrap(),
        &public_key,
    )
    .unwrap();
    let altered_manifest = format!("{manifest} ");
    assert!(crate::authenticate_manifest(
        altered_manifest.as_bytes(),
        &manifest_signature,
        crate::Channel::Stable,
        "linux-x86_64",
        &semver::Version::parse("3.9.0").unwrap(),
        &public_key,
    )
    .is_err());
    let bytes = std::fs::read(&candidate).unwrap();
    let mut corrupted = bytes.clone();
    corrupted[0] ^= 1;
    assert!(crate::download::verified_package(corrupted, &signature, &public_key).is_err());
    // Only this test uses loopback HTTP; production still enforces HTTPS and fixed hosts.
    let size = bytes.len() as u64;
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let server = std::thread::spawn(move || {
        use std::io::{Read, Write};
        let (mut stream, _) = listener.accept().unwrap();
        let mut request = [0; 1024];
        let _ = stream.read(&mut request).unwrap();
        write!(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Length: {size}\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        stream.write_all(&bytes).unwrap();
    });
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    let mut received = 0;
    let package = runtime.block_on(async {
        let response = reqwest::get(format!("http://{address}/fixture"))
            .await
            .unwrap();
        crate::download::verify_response(
            response,
            crate::MAX_UPDATE_BYTES,
            &mut |downloaded, _| received = downloaded,
            || {},
            &signature,
            &public_key,
        )
        .await
        .unwrap()
    });
    server.join().unwrap();
    assert_eq!(received, size);
    let plan = InstallPlan::new(
        Arc::new(release),
        package,
        image.clone(),
        "3.9.0".into(),
        InstallationType::AppImage,
    )
    .unwrap();
    preflight_appimage(&plan.bytes, &image, &plan.expected_version).unwrap();
    install_package(&plan.update, plan.bytes).unwrap();
    assert_ne!(std::fs::metadata(&image).unwrap().ino(), original_inode);
    assert!(
        running.0.try_wait().unwrap().is_none(),
        "old process exited during replacement"
    );
    assert_eq!(std::fs::read(&marker).unwrap(), b"preserve");
    validate_version(&image, "4.0.0").unwrap();
}

#[test]
fn preflight_rejects_mismatched_binary_without_replacing_current_image() {
    let root = tempfile::tempdir().unwrap();
    let current = root.path().join("current.AppImage");
    std::fs::write(&current, b"old image").unwrap();
    let candidate = b"#!/bin/sh\nprintf '4.1.0\\n'\n";
    assert!(preflight_appimage(candidate, &current, "4.2.0").is_err());
    assert_eq!(std::fs::read(&current).unwrap(), b"old image");
    assert!(preflight_appimage(candidate, &current, "4.1.0").is_ok());
    assert_eq!(std::fs::read_dir(root.path()).unwrap().count(), 1);
}

#[test]
fn packager_replaces_a_disposable_image_without_touching_user_data() {
    let root = std::env::temp_dir().join(format!(
        "tiktools-updater-install-test-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&root).unwrap();
    let image = root.join("TikTools.AppImage");
    let data = root.join("user.db");
    std::fs::write(&image, b"old image").unwrap();
    std::fs::set_permissions(&image, std::fs::Permissions::from_mode(0o755)).unwrap();
    std::fs::write(&data, b"user data").unwrap();
    let update = Update {
        extract_path: image.clone(),
        format: UpdateFormat::AppImage,
    };
    install_package(&update, b"new image".to_vec()).unwrap();
    assert_eq!(std::fs::read(&image).unwrap(), b"new image");
    assert_eq!(std::fs::read(&data).unwrap(), b"user data");
    assert_eq!(
        std::fs::metadata(&image).unwrap().permissions().mode() & 0o777,
        0o755
    );
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn handoff_refuses_an_unrelated_installation_source() {
    let root = std::env::temp_dir().join(format!(
        "tiktools-update-source-test-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&root).unwrap();
    let image = root.join("TikTools.AppImage");
    std::fs::write(&image, b"original").unwrap();
    let update = Update {
        extract_path: image.clone(),
        format: UpdateFormat::AppImage,
    };
    let plan = InstallPlan {
        update,
        bytes: b"replacement".to_vec(),
        target: image.clone(),
        expected_version: "4.1.0".into(),
        kind: InstallationType::AppImage,
    };
    assert!(matches!(plan.apply(), Err(InstallError::SourceChanged)));
    assert_eq!(std::fs::read(&image).unwrap(), b"original");
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn version_validation_rejects_a_different_binary_version() {
    let root = std::env::temp_dir().join(format!(
        "tiktools-updater-version-test-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&root).unwrap();
    let binary = root.join("app");
    std::fs::write(&binary, "#!/bin/sh\nprintf '4.1.0\\n'\n").unwrap();
    std::fs::set_permissions(&binary, std::fs::Permissions::from_mode(0o755)).unwrap();
    assert!(validate_version(&binary, "4.1.0").is_ok());
    assert!(validate_version(&binary, "4.2.0").is_err());
    std::fs::remove_dir_all(root).unwrap();
}
