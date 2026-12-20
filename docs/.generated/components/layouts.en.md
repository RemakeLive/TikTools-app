
### BaseSplitter.vue

[Source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/splitter/BaseSplitter.vue)

| Property | Type | Presence | Default |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' &#124; 'vertical'` | Optional | `'horizontal'` |
| `min` | `number` | Optional | `80` |
| `max` | `number` | Optional | `Infinity` |
| `step` | `number` | Optional | `16` |
| `sized` | `'start' &#124; 'end'` | Optional | `'start'` |
| `handleLabel` | `string` | Optional | `undefined` |

Own events (native control attributes are forwarded according to the component):

No own declared events.

Models:

- `size`: `number`, `{ default: 240 }`

Slots: `start`, `end`.

### MasterDetailLayout.vue

[Source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/layout/MasterDetailLayout.vue)

| Property | Type | Presence | Default |
| --- | --- | --- | --- |
| `narrow` | `boolean` | Required | `—` |
| `detailOpen` | `boolean` | Required | `—` |
| `backLabel` | `string` | Required | `—` |
| `detailTitle` | `string` | Optional | `''` |
| `min` | `number` | Optional | `240` |
| `max` | `number` | Optional | `900` |

Own events (native control attributes are forwarded according to the component):

- `back`: `[]`

Models:

- `size`: `number`, `{ default: 300 }`

Slots: `master`, `detail-actions`, `detail`.

### EditorWorkspace.vue

[Source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/editor/EditorWorkspace.vue)

| Property | Type | Presence | Default |
| --- | --- | --- | --- |
| `storageKey` | `string` | Required | `—` |
| `sidebarResizeLabel` | `string` | Required | `—` |
| `inspectorResizeLabel` | `string` | Required | `—` |
| `initialLeftWidth` | `number` | Optional | `220` |
| `initialRightWidth` | `number` | Optional | `340` |
| `sidebarOpen` | `boolean` | Optional | `true` |
| `centerOpen` | `boolean` | Optional | `true` |
| `inspectorOpen` | `boolean` | Optional | `true` |

Own events (native control attributes are forwarded according to the component):

No own declared events.

Models:

No own v-model.

Slots: `sidebar`, `canvas`, `inspector`, `canvas-toolbar`, `canvas-status`.
