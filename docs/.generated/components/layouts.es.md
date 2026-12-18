
### BaseSplitter.vue

[Código fuente](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/splitter/BaseSplitter.vue)

| Propiedad | Tipo | Presencia | Predeterminado |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' &#124; 'vertical'` | Opcional | `'horizontal'` |
| `min` | `number` | Opcional | `80` |
| `max` | `number` | Opcional | `Infinity` |
| `step` | `number` | Opcional | `16` |
| `sized` | `'start' &#124; 'end'` | Opcional | `'start'` |
| `handleLabel` | `string` | Opcional | `undefined` |

Eventos propios (los atributos de control nativo se reenvían según el componente):

Sin eventos propios declarados.

Modelos:

- `size`: `number`, `{ default: 240 }`

Slots: `start`, `end`.

### MasterDetailLayout.vue

[Código fuente](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/layout/MasterDetailLayout.vue)

| Propiedad | Tipo | Presencia | Predeterminado |
| --- | --- | --- | --- |
| `narrow` | `boolean` | Obligatoria | `—` |
| `detailOpen` | `boolean` | Obligatoria | `—` |
| `backLabel` | `string` | Obligatoria | `—` |
| `detailTitle` | `string` | Opcional | `''` |
| `min` | `number` | Opcional | `240` |
| `max` | `number` | Opcional | `900` |

Eventos propios (los atributos de control nativo se reenvían según el componente):

- `back`: `[]`

Modelos:

- `size`: `number`, `{ default: 300 }`

Slots: `master`, `detail-actions`, `detail`.

### EditorWorkspace.vue

[Código fuente](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/editor/EditorWorkspace.vue)

| Propiedad | Tipo | Presencia | Predeterminado |
| --- | --- | --- | --- |
| `storageKey` | `string` | Obligatoria | `—` |
| `sidebarResizeLabel` | `string` | Obligatoria | `—` |
| `inspectorResizeLabel` | `string` | Obligatoria | `—` |
| `initialLeftWidth` | `number` | Opcional | `220` |
| `initialRightWidth` | `number` | Opcional | `340` |
| `sidebarOpen` | `boolean` | Opcional | `true` |
| `centerOpen` | `boolean` | Opcional | `true` |
| `inspectorOpen` | `boolean` | Opcional | `true` |

Eventos propios (los atributos de control nativo se reenvían según el componente):

Sin eventos propios declarados.

Modelos:

Sin v-model propio.

Slots: `sidebar`, `canvas`, `inspector`, `canvas-toolbar`, `canvas-status`.
