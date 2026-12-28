# Remake UI upgrade checks

Run `bun run check:remake-ui` after a frozen install. It checks registered WindRust
recipes, theme tokens and inspector labels, then runs the regular Vize typecheck.

## Type regression coverage (#374)

Vize 0.898.0 lost generic model keys in `models.mts` ([upstream report](https://github.com/ubugueeei-prod/vize/issues/14943)).
Vize 0.928.0 with TypeScript 7.1.2 passes all four generic model checks
and the CompactSelect fixture. The same fixtures also passed a separate
vue-tsc 3.4.4 check with TypeScript 5.9.3. Changing only `ariaLabel` to
`aria-label` still produces TS2345 in that vue-tsc check, while Vize accepts
it. Repeat both checks on upgrades without changing the app's compiler.
The fixture files are now part of `tsconfig.json`, so every frontend
typecheck exercises the regression on platforms supported by Vize.
Keep the typed application adapters until a separate cleanup has verified
their call sites, and keep the explicit `ariaLabel` binding for CompactSelect
while [Vue language tools #6233](https://github.com/vuejs/language-tools/issues/6233)
affects kebab-case bindings.

## Reviewing styles (#375)

Compare the host recipes with the new UI package before accepting changes to the manifest. RemakeLive Studio uses root-scoped tokens, a shared popup surface with component-specific stacking, and its own danger-button foreground. Retain host layout selectors and avoid loading a global package reset. Run `bun scripts/task.ts utility-css:check` and the development Playwright specs `design-devtools` and `runtime-variables` to check component source attribution, localization and keyboard interaction.

## Repeating the compiler comparison (#374)

Run `bun run check:remake-ui` for the pinned application compiler. Run the
same model and attribute probes against Vue language tools in isolation
from the workspace lockfile.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --ignore-scripts --no-audit --no-fund vue-tsc@3.4.4 typescript@5.9.3
"$tools/node_modules/.bin/vue-tsc" -p tests/fixtures/remake-ui/tsconfig.compat.json
```

Run `bun scripts/ci/control-inventory.ts` for the #383 JSON inventory.
Each key uses the source path, control name and ordinal within that component.
Count repeated list items once at their template site and domain wrappers at
their implementation. The scope covers reviewed control tags and raw native
controls outside the demo, UI kit and shared adapters. Review new component
names when adding controls. The report excludes icons and explains each
native exception.
