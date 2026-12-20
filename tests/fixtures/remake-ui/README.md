# Remake UI upgrade checks

Run `bun run check:remake-ui` on Linux x64 (glibc 2.34 or later) after a frozen install. It checks registered WindRust recipes, theme tokens and inspector labels, then checks these fixtures with vue-tsc and the full app plus the fixtures with the temporary mapper. The regular frontend lint still checks the app with official Vize on every platform.

## Removing the mapper fork (#374)

The [mapper preview](https://github.com/nglmercer/vize/releases/tag/v0.474.0-remake.14943.1) packages source revision `8508dc2790f2291907e1e9eeafb934444a79d838` as a standalone Linux binary. The dependency pins the separate distribution commit and Bun records the archive integrity.

When upgrading Vize, change the mapper package in `tsconfig.remake.json` to `vize` and rerun the command. Vize 0.898.0 loses the generic model keys in `models.mts` ([upstream report](https://github.com/ubugeeei-prod/vize/issues/14943)). Keep the typed application adapters until both compilers accept the re-exports. Keep the explicit `ariaLabel` binding for CompactSelect while [Vue language tools #6233](https://github.com/vuejs/language-tools/issues/6233) affects kebab-case bindings.

Once both compilers pass with official Vize, remove the optional dependency, refresh the lockfile and keep the fixtures as regression coverage. Run the full vue-tsc check with `bun scripts/task.ts frontend-typecheck:full`.

## Reviewing styles (#375)

Compare the host recipes with the new UI package before accepting changes to the manifest. TikTools uses root-scoped tokens, a shared popup surface with component-specific stacking, and its own danger-button foreground. Retain host layout selectors and avoid loading a global package reset. Run `bun scripts/task.ts utility-css:check` and the development Playwright specs `design-devtools` and `runtime-variables` to check component source attribution, localization and keyboard interaction.
