# Frontend repository layout

## Plugin UI ownership

The standalone [TikTools plugin SDK](https://github.com/RemakeLive/tiktools-plugin-sdk) owns the plugin-facing UI kit, broker and guided-tour engine. PR [#241](https://github.com/RemakeLive/TikTools-app/pull/241) removed `packages/plugin-ui/` from the app. The app consumes the pinned archives under `vendor/tiktools-plugin-sdk/`, with provenance recorded alongside them.

Keep `src/plugin-ui/` as a host-side domain. Its contracts, normalization, bindings and actions feed the app renderer. `src/plugin-ui/legacy-v3-adapter.ts` converts existing schema-v3 descriptors and imports application-specific automation types and option-source normalization. `src/web/pages/plugin-page/ui/PluginPage.vue` still calls it. Moving the adapter into the standalone SDK would couple that SDK to host internals, and removing it would drop compatibility for existing plugin manifests. The app imports this domain through `@plugin-ui/*`.

## Demo and overlays

Keep the deployed browser demo under `src/web/demo/`. This is a production site entry with its own Vite configuration, application bootstrap, fictional runtime, examples and recording tools. Import demo modules from other domains through `@demo/*`, including documentation and test consumers. Pure test-only harnesses belong under `tests/`.

The `prototypes/overlay-editor/` experiment was deleted in commit `224fd51d2`. The active editor is `src/web/pages/overlays/ui/OverlaysPage.vue`, with the widget document and preview machinery used by the application. Preserve the Git history for the old prototype; there is no checked-out prototype to move or delete.

## Feature slices

The five `cloud-*` feature directories represent distinct user workflows (account, bundles, integrations, library and sync). They share existing domain stores and infrastructure; several cross-reference import, plugin and library UI. The automation feature directories similarly express specific operations: action/event editing, record lifecycle, management, review and recovery.

Keep the current Feature-Sliced Design layers, existing feature paths and public imports for this refactor. Grouping the cloud or automation families would move multiple interdependent features along with their tests and documentation, with little immediate simplification from the path changes alone. A separate structural proposal can first map each family's dependency direction and shared state, identify actual common responsibilities, then migrate one bounded slice at a time.
