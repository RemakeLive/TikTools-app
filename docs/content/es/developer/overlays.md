---
title: "SDK de widgets, gateway y límites de overlays"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "es"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "e12c0c4188a885f1540e923bc8b3acfc492e8859ff20f25c2227fa4704ff48c4"
order: 170
---

# SDK de widgets, gateway y límites de overlays {#widget-sdk-gateway-and-overlay-boundaries}

## Objetivo y requisitos {#goal-and-prerequisites}

Construye un widget que comparta renderizado entre vista previa local y salida OBS. Usa las herramientas Vue instaladas y conoce los [eventos](events.md). La vista previa no necesita gateway ni credenciales. La salida en vivo requiere el plugin event-gateway instalado por separado y su credencial específica para widgets.

## Añadir una plantilla {#add-a-template}

La aplicación se distribuye sin Event Gateway ni los recursos de navegador de OBS. La vista previa local sigue disponible.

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

Las vistas previas integradas y el SDK están implementados. Existen editor Cloud y código `cloud-overlay`, pero continúan los límites de validación OBS real, ilustraciones/fuentes en vivo y aplicación desde paquetes. Changes de Overlays es un seguimiento sin integrar. Rankings sigue oculto en navegación normal aunque existan widgets de clasificación.

## Recuperación {#recovery}

Ante una vista previa vacía, comprueba vida del controlador, valores del esquema y dimensiones antes de debilitar políticas de origen. En vivo, revisa salud, credencial de widget y huecos explícitos. Chromium sin interfaz no demuestra aceptación OBS. El [SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) y las pruebas de protocolo compartido son las referencias actuales.

## Detalles de operación {#operational-details}

Ejecuta la prueba del gateway real en el repositorio de plugins con Rust y Chromium instalados. Verifica la URL en OBS con eventos en vivo por separado.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
