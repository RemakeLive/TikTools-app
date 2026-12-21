---
title: "Versiones, paquetes y puertas del actualizador"
docId: "developer.releases"
translationKey: "developer.releases"
locale: "es"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "5b46075f9a55a2c93b0533376ef747d4b1cc2e6c7167a61c529f411a5eb8e898"
translationRevision: "77ec2f39d23ede8e88e9fd229066fd44a905260214ec3e48232aff373710e49e"
order: 220
---

# Versiones, paquetes y puertas del actualizador {#releases-packages-and-updater-gates}

## Objetivo y requisitos {#goal-and-prerequisites}

Prepara artefactos revisables y distingue descargas verificadas de instalación automática. Este flujo de mantenimiento requiere herramientas de plataforma y material de firma protegido. Los colaboradores pueden inspeccionar empaquetado y versiones sin publicar ni crear etiquetas.

## Preparar artefactos coherentes {#prepare-consistent-artifacts}

`package.json`, `Cargo.toml` del workspace y `Cargo.lock` comparten versión. Usa el ejecutor en vez de modificar una sola por separado:

```sh
bun scripts/task.ts version check
bun scripts/task.ts frontend-build
bun scripts/task.ts rust build -p tiktools-desktop --release --locked
```

Un cambio intencional de mantenimiento utiliza `bun scripts/task.ts version bump v4.2.3` con la versión elegida. La aplicación se distribuye sin Event Gateway ni los recursos de navegador de OBS. La vista previa local sigue disponible. El empaquetado coloca el ejecutable junto a `web/index.html` y publica sumas de comprobación. Los flujos de instalación generan además NSIS, DEB y AppImage y comparan sus recursos con la preparación portable. Los plugins siguen siendo instalaciones independientes.

Las tarjetas de versiones de la documentación utilizan una instantánea de las publicaciones de GitHub. Actualízala explícitamente cuando quieras incorporar publicaciones nuevas:

```sh
bun scripts/release/refresh-docs-releases.ts
```

Este paso consulta GitHub y conserva únicamente publicaciones y archivos publicados cuya carga haya terminado. Revisa los datos resultantes antes de incluirlos en el sitio. La compilación consume la instantánea local y funciona sin consultar GitHub; las tarjetas muestran su fecha de consulta y enlazan las publicaciones actuales para que el lector compruebe cambios posteriores. Una etiqueta de código sin instaladores publicados no debe convertirse en un botón de descarga inventado.

Actualízala como parte de cada publicación, junto a la comprobación de versión. El job `docs` de CI ejecuta `bun scripts/release/refresh-docs-releases.ts --check`, que falla cuando la publicación más reciente no está en la instantánea o cuando no se puede leer la API de GitHub.

Usa `RemakeLive/TikTools-app` en los enlaces de las notas de versión públicas, incluidas las antiguas, para no depender de las redirecciones de GitHub tras el cambio de propietario. Conserva las etiquetas, las rutas y los registros históricos.

## Revisar la confianza del actualizador {#review-updater-trust}

`tiktools-app-update` utiliza metadatos de canal y paquetes firmados. Clave pública confiable, activación del feed y recursos publicados/verificados son requisitos separados. Las sumas SHA256 por sí solas no habilitan el actualizador. No reutilices claves de editor de plugins para actualizaciones de aplicación.

El host limita descargas y redirecciones; la entrega al instalador espera un cierre seguro de núcleo y WebView. AppImage exige además `TIKTOOLS_APP_UPDATE_INSTALL_ENABLED=1` al compilar. NSIS requiere su puerta `TIKTOOLS_APP_UPDATE_NSIS_ENABLED=1`. La existencia del código o una prueba de firma no justifica activarlas en distribuciones.

## Resultado esperado y estado {#expected-result-and-status}

Empaquetado portable y herramientas de instalación están implementados. Comprobaciones/descargas dependen del aprovisionamiento; reemplazo y reinicio automáticos siguen experimentales. Linux extraído o desconocido usa instalación manual. Iniciar NSIS no permite que el proceso antiguo, ya cerrado, declare éxito del instalador.

## Verificación y recuperación {#verify-and-recover}

Ejecuta `bun scripts/task.ts rust test -p tiktools-app-update --locked` para muestras locales de protocolo/firma. La aceptación de actualización, fallos, conservación de perfil y reinicio necesita instalaciones compatibles desechables. Conserva el artefacto previo verificado; publicar parcialmente feed/firma debe fallar de forma cerrada. No actives la entrega si el cierre de plugins permanece incierto. El [flujo de versiones](https://github.com/RemakeLive/TikTools-app/blob/remake/.github/workflows/release.yml) y el código poseen las puertas actuales; los planes históricos no son instrucciones de despliegue.

## Detalles de operación {#operational-details}

Empaquetado portable local exige versiones coincidentes de fuente/manifiestos/binario, web construidos y ejecutable release. El ejemplo usa versión actual; cambia tag solo con cambio intencional. `package` valida binario/layout y escribe `release/TikTools-<version>-<platform>.tar.gz` (Linux) o `.zip` (Windows). `RELEASE_BINARY` elige otro binario. En Windows usa asignaciones PowerShell y `windows-x86_64`. Instaladores requieren dependencias y cargo-packager fijado del workflow; después `bun scripts/release/package-installers.ts` con mismo tag/plataforma. Portable no produce NSIS/DEB/AppImage.

Conjunción compilada: checks exigen `TIKTOOLS_APP_UPDATE_FEED_ENABLED=1` Y `TIKTOOLS_APP_UPDATE_PUBLIC_KEY` válida; AppImage también `TIKTOOLS_APP_UPDATE_INSTALL_ENABLED=1` Y origen compatible detectado; NSIS además `TIKTOOLS_APP_UPDATE_NSIS_ENABLED=1`. Son valores de compilación. El workflow transforma variable de repositorio `TIKTOOLS_UPDATE_PUBLIC_KEY` en clave/feed. Sin ella puede publicar assets/checksums sin feed firmado. Con ella exige clave/password protegidas, firma de manifiesto exacto y paquete, assets publicados verificados y promoción autenticada. Firma updater es distinta de firma OS y editor de plugins.

Tests predeterminados omiten aceptación AppImage real. Dos tests ignorados necesitan fixture AppImage real descartable que informe versión 4.0.0 (aserción actual), FUSE y signer cargo-packager; reemplazo necesita pantalla. Configura `TIKTOOLS_TEST_APPIMAGE`, lista tests y ejecuta expresamente `preflight_runs_a_real_appimage` y `packager_replaces_a_running_disposable_appimage_without_touching_its_profile` con `-- --ignored --nocapture`. Árbol extraído no sustituye montaje. Observa reemplazo, versión, reinicio y perfil. NSIS exige aceptación posterior independiente; proceso antiguo no certifica éxito.

```sh
bun scripts/task.ts frontend-build
bun scripts/task.ts rust build -p tiktools-desktop --release --locked
RELEASE_TAG=v4.2.2 RELEASE_PLATFORM=linux-x86_64 bun scripts/task.ts package
```

```powershell
$env:RELEASE_TAG = 'v4.2.2'
$env:RELEASE_PLATFORM = 'windows-x86_64'
bun scripts/task.ts package
```

```sh
TIKTOOLS_TEST_APPIMAGE=/absolute/path/disposable-v4.0.0.AppImage bun scripts/task.ts rust test -p tiktools-app-update --locked preflight_runs_a_real_appimage -- --ignored --nocapture
```
