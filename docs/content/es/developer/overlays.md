---
title: "SDK de widgets, gateway y límites de overlays"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "es"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "71da816a2370841a1f1ea2c96cfed7c96a55f1a7eeba1d9d3e613425853789af"
translationRevision: "1d100818eac03abd7a55a90d209fabe7cfab5b5fec06b5e18a42ee601745a806"
order: 170
---

# SDK de widgets, gateway y límites de overlays {#widget-sdk-gateway-and-overlay-boundaries}

## Objetivo y requisitos {#goal-and-prerequisites}

Construye un widget que comparta renderizado entre vista previa local y salida OBS.

## Añadir una plantilla {#add-a-template}

La aplicación se distribuye sin Event Gateway ni los recursos de navegador de OBS.

Guarda una plantilla Vue en el editor y copia su URL de OBS. El navegador carga el documento guardado por ID. Para cambiar un comportamiento, edita `src/widgets/runtime/behavior/factory.ts` y sus ejemplos en el repositorio de plugins. Ejecuta allí estos comandos.

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## Protocolo del gateway {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` controla autenticación, suscripciones, latido, reconexión y huecos. Los widgets consumen sobres canónicos, sin conectarse directamente a TikTok. `/ws/widgets` es distinto de la superficie completa para clientes externos. Analiza los mensajes mediante el módulo compartido y conserva el límite de credenciales sin pasar un token completo por la WebView principal.

## Resultado esperado y estado {#expected-result-and-status}

El plugin instalado aporta el editor, la vista previa y las fuentes de navegador. Prueba cada versión compatible con las URL de documentos existentes y las fuentes antiguas antes de actualizar.

## Recuperación {#recovery}

Ante una vista previa vacía, comprueba vida del controlador, valores del esquema y dimensiones antes de debilitar políticas de origen. En vivo, revisa salud, credencial de widget y huecos explícitos. Chromium sin interfaz no demuestra aceptación OBS. El [SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) y las pruebas de protocolo compartido son las referencias actuales.

## Detalles de operación {#operational-details}

Ejecuta la prueba del gateway real en el repositorio de plugins con Rust y Chromium instalados. Verifica la URL en OBS con eventos en vivo por separado.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
