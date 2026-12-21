---
title: "Preparar superposiciones para OBS"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "es"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
translationRevision: "d2f7465c5a2980f67fa6902b3d51106e4663fd5157c651f6cdedbf2ef5815ce2"
order: 10
---

# Preparar superposiciones para OBS {#prepare-overlays-for-obs}

## Objetivo y requisitos {#goal-and-prerequisites}

Para OBS, revisa **Overlays** (`tiktools.event-gateway`) en **Plugins**. La instalación es opcional. Omitir la recomendación no cambia la aplicación.

## Diseñar y previsualizar {#design-and-preview}

Abre **Gateway → Widgets** en la aplicación de escritorio. El editor integrado permite previsualizar localmente las plantillas sin scripts, incluso sin Event Gateway. Las vistas previas con scripts y la salida en directo a OBS requieren que el plugin esté en ejecución.

## Respaldo en la nube {#use-the-cloud-library}

Usa **Respaldar en la nube** en el editor de escritorio si tu cuenta lo permite. Conserva el documento original hasta comprobar la copia.

## Resultado esperado y estado {#expected-result-and-status}

El editor sigue disponible en la aplicación de escritorio. La demo pública no incluye el editor.

## Recuperación {#recovery}

Si falta la salida en directo, comprueba en **Gateway → Integraciones** que Event Gateway esté en ejecución. Conserva las URL de OBS existentes.

## Detalles de operación {#operational-details}

Los enlaces de documentos usan `/widgets/cloud-overlay/#doc=<id>`. Los enlaces antiguos pueden contener credenciales. Mantenlos en privado.
