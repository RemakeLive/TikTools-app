
### BaseSplitter.vue

[Code source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/splitter/BaseSplitter.vue)

| Propriété | Type | Présence | Valeur par défaut |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' &#124; 'vertical'` | Facultative | `'horizontal'` |
| `min` | `number` | Facultative | `80` |
| `max` | `number` | Facultative | `Infinity` |
| `step` | `number` | Facultative | `16` |
| `sized` | `'start' &#124; 'end'` | Facultative | `'start'` |
| `handleLabel` | `string` | Facultative | `undefined` |

Événements propres (les attributs des contrôles natifs sont transmis selon le composant):

Aucun événement propre déclaré.

Modèles:

- `size`: `number`, `{ default: 240 }`

Slots: `start`, `end`.

### MasterDetailLayout.vue

[Code source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/layout/MasterDetailLayout.vue)

| Propriété | Type | Présence | Valeur par défaut |
| --- | --- | --- | --- |
| `narrow` | `boolean` | Obligatoire | `—` |
| `detailOpen` | `boolean` | Obligatoire | `—` |
| `backLabel` | `string` | Obligatoire | `—` |
| `detailTitle` | `string` | Facultative | `''` |
| `min` | `number` | Facultative | `240` |
| `max` | `number` | Facultative | `900` |

Événements propres (les attributs des contrôles natifs sont transmis selon le composant):

- `back`: `[]`

Modèles:

- `size`: `number`, `{ default: 300 }`

Slots: `master`, `detail-actions`, `detail`.

### EditorWorkspace.vue

[Code source](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/editor/EditorWorkspace.vue)

| Propriété | Type | Présence | Valeur par défaut |
| --- | --- | --- | --- |
| `storageKey` | `string` | Obligatoire | `—` |
| `sidebarResizeLabel` | `string` | Obligatoire | `—` |
| `inspectorResizeLabel` | `string` | Obligatoire | `—` |
| `initialLeftWidth` | `number` | Facultative | `220` |
| `initialRightWidth` | `number` | Facultative | `340` |
| `sidebarOpen` | `boolean` | Facultative | `true` |
| `centerOpen` | `boolean` | Facultative | `true` |
| `inspectorOpen` | `boolean` | Facultative | `true` |

Événements propres (les attributs des contrôles natifs sont transmis selon le composant):

Aucun événement propre déclaré.

Modèles:

Aucun v-model propre.

Slots: `sidebar`, `canvas`, `inspector`, `canvas-toolbar`, `canvas-status`.
