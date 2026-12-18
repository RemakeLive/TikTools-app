
### BaseSplitter.vue

[ソースコード](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/splitter/BaseSplitter.vue)

| プロパティ | 型 | 必須・任意 | 既定値 |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' &#124; 'vertical'` | 任意 | `'horizontal'` |
| `min` | `number` | 任意 | `80` |
| `max` | `number` | 任意 | `Infinity` |
| `step` | `number` | 任意 | `16` |
| `sized` | `'start' &#124; 'end'` | 任意 | `'start'` |
| `handleLabel` | `string` | 任意 | `undefined` |

独自のイベント（ネイティブコントロールの属性はコンポーネントの仕様に従って転送されます）:

独自のイベントは宣言されていません。

モデル:

- `size`: `number`, `{ default: 240 }`

Slots: `start`, `end`.

### MasterDetailLayout.vue

[ソースコード](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/layout/MasterDetailLayout.vue)

| プロパティ | 型 | 必須・任意 | 既定値 |
| --- | --- | --- | --- |
| `narrow` | `boolean` | 必須 | `—` |
| `detailOpen` | `boolean` | 必須 | `—` |
| `backLabel` | `string` | 必須 | `—` |
| `detailTitle` | `string` | 任意 | `''` |
| `min` | `number` | 任意 | `240` |
| `max` | `number` | 任意 | `900` |

独自のイベント（ネイティブコントロールの属性はコンポーネントの仕様に従って転送されます）:

- `back`: `[]`

モデル:

- `size`: `number`, `{ default: 300 }`

Slots: `master`, `detail-actions`, `detail`.

### EditorWorkspace.vue

[ソースコード](https://github.com/RemakeLive/TikTools-app/blob/remake/src/web/shared/ui/editor/EditorWorkspace.vue)

| プロパティ | 型 | 必須・任意 | 既定値 |
| --- | --- | --- | --- |
| `storageKey` | `string` | 必須 | `—` |
| `sidebarResizeLabel` | `string` | 必須 | `—` |
| `inspectorResizeLabel` | `string` | 必須 | `—` |
| `initialLeftWidth` | `number` | 任意 | `220` |
| `initialRightWidth` | `number` | 任意 | `340` |
| `sidebarOpen` | `boolean` | 任意 | `true` |
| `centerOpen` | `boolean` | 任意 | `true` |
| `inspectorOpen` | `boolean` | 任意 | `true` |

独自のイベント（ネイティブコントロールの属性はコンポーネントの仕様に従って転送されます）:

独自のイベントは宣言されていません。

モデル:

独自の v-model はありません。

Slots: `sidebar`, `canvas`, `inspector`, `canvas-toolbar`, `canvas-status`.
