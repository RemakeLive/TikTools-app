---
title: "Runtimes de plugins y límites de confianza"
docId: "developer.plugins.runtimes"
translationKey: "developer.plugins.runtimes"
locale: "es"
audience: "developer"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "76c5c4c5ca352e41821046209bc53c2c4dc5b89c8a7f572470d1fe5e24f0714b"
translationRevision: "4a36263917fa2b7ea8c3b2b29811da7a70bc8fe19fe15bc962bb4b1303951fd5"
order: 260
---

# Runtimes de plugins y límites de confianza {#plugin-runtimes-and-trust-limits}

## Objetivo y requisitos {#goal-and-prerequisites}

Elige un formato ejecutable cuyas dependencias y confianza correspondan al host. Lee la [introducción](index.md), valida el manifiesto contra la compilación real e inspecciona restricciones de plataforma antes de cargar código. Compatibilidad de protocolo, ABI y permisos son comprobaciones independientes.

## Elegir un runtime implementado {#choose-an-implemented-runtime}

| Runtime | Ejecución | Confianza y portabilidad |
| --- | --- | --- |
| `native` | ABI C mediante `libloading` | Código confiable dentro del proceso; específico del destino |
| `process` | Ejecutable independiente, stdin/stdout enmarcado | Aísla caídas; permisos normales del usuario |
| `napi-vm` | JavaScript anticipado sobre QuickJS con `rquickjs` | Efectos denegados por defecto; addons cambian la confianza |
| `declarative` | Descriptores de integración validados | Sin programa invitado; efectos por el host |
| `wasm` | Ranura opcional | Motor general no activado en compilaciones normales |

La ABI nativa v1 intercambia bytes serializados mediante una tabla C pequeña; no cruzan contenedores Rust, objetos de rasgo ni futuros. Las bibliotecas permanecen cargadas hasta cerrar. El proceso usa longitud u32 little-endian seguida de bytes JSON, no RPC por líneas. Evita escribir diagnósticos en stdout enmarcado.

## Entender la compatibilidad QuickJS {#understand-quickjs-compatibility}

El nombre `napi-vm` permanece estable, pero las afirmaciones de un intérprete Rust separado son históricas. Los invitados reciben globales compatibles documentados, no Node completo. `napi_get_uv_event_loop` no está admitido. Los addons `.node` usan una ruta confiable explícita, permitida y verificada con SHA-256 dentro del proceso; el nombre del runtime JavaScript no los vuelve seguros.

```sh
cargo test --manifest-path ../tiktools-plugin-runtime/Cargo.toml -p tiktools-plugin-loader --lib --locked
bun scripts/task.ts test bun packages
```

Usa pruebas dirigidas cuando la suite completa de addons requiera herramientas ausentes.

## Resultado esperado y estado {#expected-result-and-status}

El analizador rechaza protocolo/ABI incompatibles antes de cargar. Android permite QuickJS portable y ejecutables de proceso Android/Bionic válidos, pero rechaza bibliotecas dinámicas y `.node`. Un artefacto Linux/glibc de escritorio no sirve como plugin de proceso Android.

## Recuperación {#recovery}

Reinicia un host privado tras reemplazar una biblioteca nativa. Si el inicio agota su plazo y queda incierto, el gestor conserva la identidad y bloquea sustituciones; no eludas ese estado declarando cierre correcto. Los buffers de eventos son acotados y pueden informar retraso; emitir durante inicio no constituye una cola duradera. La [implementación del cargador](https://github.com/RemakeLive/tiktools-plugin-runtime/tree/7347b0e4da01941cee7edad8bff621767e1932eb/crates/tiktools-plugin-loader/src) define motor y ciclo de vida actuales.

## Detalles de operación {#operational-details}

Los límites actuales son 512 MiB de memoria QuickJS, pila 2 MiB, presupuesto de interrupción por llamada, tramas 16 MiB y hasta 128 llamadas en cola por instancia. Son límites, no garantía de cancelar efectos. Un proceso agotado se termina/retira; una llamada nativa no se puede matar con seguridad y se conserva la instancia. Sus efectos OS pueden haber ocurrido. Revisa resultado original y ciclo de vida antes de sustituir/reintentar. Addons `.node` confiables usan privilegios del host, fuera del límite JS.
