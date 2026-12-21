---
title: "Usar TikTools"
docId: "user.overview"
translationKey: "user.overview"
locale: "es"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "2b6ad525ad6754b09b9e31a44ca1ee832948545fb9da711ac25cc785549bf219"
translationRevision: "bbf7968f3fc74b9b2a63249ece2fc7b544b2f4beaa99ae82da9fd53dd79e4361"
order: 0
---

# Usar TikTools {#use-tiktools}

TikTools conecta un escritorio Windows o Linux a un TikTok LIVE, muestra sus eventos, conserva puntos de espectadores y ejecuta reglas en tu equipo. La interfaz de escritorio y el host opcional sin interfaz comparten el mismo núcleo Rust. La cuenta Cloud es independiente de la conexión con TikTok.

## Elige tu primera tarea {#choose-your-first-task}

1. Revisa los [requisitos](requirements.md) e [instala un binario publicado](installation.md). Para usar el escritorio no necesitas Rust, Cargo ni Bun.
2. [Conecta con un LIVE](first-live.md), empezando sin cookie de TikTok cuando la sala permita acceso de invitado.
3. Usa **Live feed** para inspeccionar eventos. **Points** conserva totales por espectador; **Analytics** muestra estadísticas. **Automations** relaciona disparadores con acciones configuradas.
4. Instala integraciones opcionales desde **Plugins**. Los paquetes externos se distribuyen por separado de la aplicación.
5. Usa **Gateway → Widgets** para preparar una fuente de navegador de OBS. Instala Event Gateway desde **Gateway → Integraciones** para enviar eventos en vivo a los widgets.

## Funciones disponibles y experimentales {#available-and-experimental-features}

La navegación principal muestra Live feed, Points, Analytics, Connections, Automations, Plugins, Gateway y Settings. Rankings y competencias tienen un motor nativo y una ruta directa, pero su página de gestión sigue oculta en la navegación normal. Los diseños antiguos pueden describir funciones que todavía no están publicadas.

Los cambios de plugins en Cloud y las Variables revisadas usan controles explícitos por sección. Automations compara actualmente contra una referencia local; ese botón no publica perfiles en Cloud. Los transportes de colaboración y algunos procesos de instalación siguen siendo experimentales. Un control deshabilitado suele indicar una capacidad ausente del host o un requisito pendiente.

## Si algo falla {#when-something-fails}

Abre **Diagnostics**, conserva el origen del error y su identificador de solicitud, y anota la versión instalada. Evita incluir cookies, tokens de invitación o valores privados de variables. Empieza por la recuperación de cada guía y después consulta soporte. La demo interactiva usa datos ficticios y no demuestra que funcionen tu cuenta TikTok, OBS o tu red.

Para trabajar con el código fuente, utiliza la [documentación de desarrollo](../developer/index.md).
