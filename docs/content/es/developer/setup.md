---
title: "Preparación y ciclos de desarrollo"
docId: "developer.setup"
translationKey: "developer.setup"
locale: "es"
audience: "developer"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "48eae354bdafe3a0b3e4eecd43bf814dea3282f8fc4e311f12f9661d9af70d05"
translationRevision: "b47875b5fe9ded4e0c68cd081363c3e5ac3c50bff1d18260f3ab9a59a9baa247"
order: 10
---

# Preparación y ciclos de desarrollo {#development-setup-and-loops}

## Objetivo y requisitos {#goal-and-prerequisites}

Compilar el código actual de `remake` sin modificar el perfil instalado del usuario. Utiliza Bun 1.4.4, indicado en `package.json`, Rust 1.95 o posterior y un Node compatible con el Vite del lockfile: `^20.19.0 || >=22.12.0`. CI usa actualmente Rust 1.99.1. Compilar es distinto de [instalar un binario](../user/installation.md).

## Preparación por plataforma {#platform-setup}

En Windows instala MSVC Build Tools, WebView2 y Strawberry Perl nativo para OpenSSL vendorizado. El wrapper de Cargo detecta MSVC y Perl nativo, respetando los overrides explícitos `OPENSSL_SRC_PERL`/`PERL`. El Perl de MSYS/Cygwin no sirve para esta ruta MSVC. LLVM `lld-link` es opcional.

Si Cargo muestra `path too long` al descargar Vize, abre PowerShell en el repositorio y usa una carpeta de Cargo corta y escribible para esa sesión. Cambia `C:\c` si no puedes escribir ahí. Ejecuta primero la descarga para comprobar que funciona y después inicia la aplicación. Esto no cambia la configuración de Git ni el registro de Windows.

```powershell
$env:CARGO_HOME = 'C:\c'
cargo fetch --locked
bun run start
```

Para desarrollar el escritorio en Ubuntu 24.04, CI instala `libasound2-dev`, `libappindicator3-dev`, `libgtk-3-dev`, `libwebkit2gtk-4.1-dev`, `libxdo-dev` y `pkg-config`. Empaquetar AppImage también requiere los metadatos de desarrollo de GStreamer, sus plugins base/good/libav y el scanner. Linux usa el enlazador predeterminado del objetivo de Rust, salvo que configures otro. En GNU/Linux x86-64, la versión fijada de Rust usa el `rust-lld` que incluye. Android/Termux utiliza un toolchain Android nativo, no esas bibliotecas de escritorio.

## Instalar dependencias {#install-dependencies}

```sh
git switch remake
bun ci
```

Conserva los lockfiles de Bun y Cargo. Utiliza `bun install` sólo al cambiar dependencias intencionalmente. La documentación es un workspace explícito: VitePress estable tiene su dependencia Vite aislada y la aplicación conserva Vite 8. No fuerces ambos a una sola versión mayor.

## Elige un ciclo {#choose-a-loop}

```sh
bun run start                 # Vite y host de escritorio Wry de desarrollo
bun run dev                   # desarrollo en navegador local, sin preparar plugins de ejemplo
bun scripts/task.ts serve     # sólo Vite; las operaciones nativas necesitan host/adaptador real
bun scripts/task.ts packaged  # frontend empaquetado, sin URL de desarrollo
```

`start` inicia Vite, espera su URL asignada y ejecuta el escritorio con `TIKTOOLS_DEV_URL`. Puede preparar plugins desde el checkout externo `plugins-example-tiktools`, encontrado mediante `TIKTOOLS_PLUGINS_REPO` o un directorio hermano. No compila implementaciones de plugins incluidas en este repositorio. Usa `TIKTOOLS_SKIP_DEV_PLUGINS=1` para omitir esa preparación. Un host existente no se sustituye: el arranque informa de un propietario abierto.

Instala las dependencias del checkout externo antes de iniciar. Desde el checkout de TikTools, los comandos siguientes instalan su toolchain bloqueado, preparan paquetes sin abrir un host y crean archivos distribuibles en `dist/plugins/`. La preparación recompila las interfaces desde sus fuentes y reemplaza el contenido generado de `.dev-plugins`. `TIKTOOLS_PLUGINS_REPO=off` vacía ese directorio y no carga paquetes externos de desarrollo; los plugins instalados del usuario se gestionan por separado.

La ruta hermana siguiente es solo un ejemplo local. CI no requiere ese checkout; usa una ruta absoluta en `TIKTOOLS_PLUGINS_REPO` si tu distribución de carpetas es distinta.

```sh
bun install --frozen-lockfile --cwd ../plugins-example-tiktools
bun scripts/task.ts prepare-plugins
bun scripts/task.ts plugins --all
```

Para pruebas nativas aisladas, asigna a `TIKTOOLS_HOME` un directorio descartable antes de iniciar el host. Utiliza el mismo directorio desde las terminales CLI que lo controlan. Nunca elimines un bloqueo de propietario activo.

## Validar y recuperar {#validate-and-recover}

```sh
bun scripts/task.ts frontend-lint
bun scripts/task.ts frontend-test
bun scripts/task.ts frontend-build
bun scripts/task.ts rust fmt --all -- --check
bun scripts/task.ts rust-lint
bun scripts/task.ts rust test --workspace --locked -- --test-threads=1
```

Ejecuta pruebas enfocadas al iterar y conserva todos los gates obligatorios de CI antes de integrar. Evita varias compilaciones Cargo sobre el mismo target mientras se cronometran tests de firma que invocan Cargo. Si el arranque detecta un host anterior, detén su proceso limpiamente; si falta un enlazador o una biblioteca WebView, corrige el entorno antes de cambiar la lógica de la aplicación.
