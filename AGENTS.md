# Agent notes

## Code reviews

- For code reviews, use multiple independent subagents on a fast model (Sol,
  Terra or whichever fast model the current setup provides) with low or medium
  reasoning, never high: several fast reviewers cover more than one slow pass.
  Keep the rule model-agnostic so it works the same under muse, opencode or any
  other harness. Pick the fastest agent that fits each job (`explore` to locate
  code and trace call sites, `general` to reason about a subsystem). Split responsibilities by
  subsystem and ask for evidence and regression cases. The lead agent verifies
  the findings and coordinates fixes and tests. Keep heavy checks sequential
  across all reviewers.
- CodeRabbit is optional. Do not depend on its availability or approval.

## Git

- Never add `Co-Authored-By` (or any co-author trailer) to commits in this repository.
- Commits carry no agent attribution, but agent-authored issues and pull
  requests must. End every issue or PR body an agent creates with an
  attribution footer naming the agent and whether the content was automated:
  `Created automatically by an AI coding agent: <agent name>.` when a human
  did not write or send it, or `Created by a human, with help from an AI
  coding agent (not automated): <agent name>.` when a human authored and
  sent it with agent assistance. On later edits preserve the original
  attribution and append `Edited automatically by an AI coding agent: <agent name>.`
  for automated edits, or identify the human-assisted edit accordingly.

## Language

- Write commits, pull requests, code comments and agent-facing docs in
  English by default. Use other languages for localized content, quotes
  or when explicitly requested.
- Write every GitHub issue — title and body, whether newly created or edited — in
  English, always. Do not file issues in Spanish or any other language, and
  translate an existing non-English issue to English when editing it, preserving
  its meaning, code blocks, identifiers, links, labels, and checklists. The only
  exceptions are quoted user- or upstream-reported text and localized user-facing
  content.

## Dev control CLI

- `bun run tiktools <args>` is the control CLI passthrough (`scripts/task.ts cli`): it runs
  `target/debug/tiktools` forwarding every argument and propagating the exact exit code. The
  binary is built only when missing — cargo's freshness check costs minutes on this machine,
  so after editing Rust crates rebuild explicitly with
  `bun scripts/task.ts rust build -p tiktools-cli`.
- Do not symlink the binary into `~/.local/bin` and do not `cargo install --path
  crates/tiktools-cli`: both diverge silently from the checkout the developer is actually
  testing, and production usage goes through the packaged AppImage anyway.
- Control commands need a running host; for headless use start one with
  `bun run tiktools host --ipc` (refuses to start if one is already running).

## Resource constraints

- This machine has **12 logical CPUs but only 14 GiB RAM** — memory, not CPU,
  is the constraint (`nproc` prints 2 only because `OMP_NUM_THREADS=2` is set
  in the environment; there is no cgroup CPU quota). Never run heavy
  verification steps (frontend-lint, cargo test, vitest, contracts) in
  parallel background shells — run them strictly one at a time. Parallel runs
  already triggered systemd-oomd kills that took down the whole IDE.
- If the user runs OBS/Discord or other heavy apps, prefer the lightest
  verification that covers the change instead of the full matrix.

## Verification

- Rust: `cargo test -p tiktools-core`, `cargo test -p tiktools-contracts`, `cargo clippy`
- Web: `bun scripts/task.ts frontend-lint` (lint-custom + Vize typecheck), `bun scripts/task.ts test web <filter>`
- Contracts: `bun run check`

## CI maintenance: feedback loop for actions and toolkits

CI maintenance keeps this project fast instead of carrying deprecated or slow
toolkits by habit. It audits every GitHub Actions workflow (`.github/workflows/`) and every
toolkit they pin, measures before and after each change, and replaces a toolkit
only with evidence of maintenance, deprecation state, and measured time.
  [Forge](docs/internal/forge/compiler-backend.md) is the separate Rust
  codegen backend, not the name of this maintenance process.

- The tracking issue is [RemakeLive/TikTools-app#159](https://github.com/RemakeLive/TikTools-app/issues/159).
  Keep it as the parent for CI maintenance work; after the docs-only first step, change
  one workflow per PR.
- Rust test-suite and CI optimization, including extracting stable toolkits
  into cached standalone repositories, is tracked in
  [RemakeLive/TikTools-app#161](https://github.com/RemakeLive/TikTools-app/issues/161).
- Report suspected vulnerabilities privately to the responsible maintainers
  through their security policy or private vulnerability reporting channel.
  If neither is available, ask the user for a private route. Keep sensitive
  details out of public issues, PRs and upstream reports until disclosure is
  coordinated. This takes precedence over the public reporting rules below.
- When you find any problem, bug, divergence, or future improvement — in
  actions, toolkits, dependencies, or unrelated code you happened to inspect —
  do not silence it and do not just mention it in chat. Create a GitHub issue
  in RemakeLive/TikTools-app, label it `pending` (plus `ci-maintenance` when it belongs to
  the CI audit), and link it in your handoff. If it is already tracked, link the
  existing issue and add any missing labels instead of duplicating it.
- When the cause belongs to another project, also report it upstream (issue,
  and a PR when the fix is small) and link the upstream report from the local
  pending issue. The local issue stays `pending` until there is an upstream
  answer or a local fix; removing the label is the resolution, not filing it.
- Never silence a divergence locally (ignore comments, lint exclusions,
  timeout bumps, dependency pins) without linking the local pending issue
  and, when applicable, the upstream report.
- Record measured durations when you change a workflow. A slower or equal
  result is not an optimization, however modern the replacement looks.

## Vize typecheck (upstream collaboration)

- `bun scripts/task.ts frontend-typecheck:vize` is the frontend typecheck
  through Vize's content mapper on TypeScript 7.1 (`tsconfig.json`).
  This includes the Remake UI generic re-export fixtures (#374).
  `frontend-typecheck:full` remains an alias for this check.
- Documentation uses the same mapper in `docs/tsconfig.json`.
  The documentation reference generator and alias contract test use the
  native TypeScript 7 AST and asynchronous compiler API. The app, demo, widget
  and plugin testbed builds use the Vize Vite compiler, removing the classic
  compiler dependency tracked in #422.
- The development inspector uses component source filenames. The Vize Vite
  compiler is pinned to the [0.924.0 backport artifact](https://github.com/nglmercer/vize/releases/tag/tiktools-vite-plugin-0.924.0-15027.1)
  carrying [vize#15027](https://github.com/ubugeeei-prod/vize/pull/15027) (TikTools #425).
  Return to the published upstream package when it includes this fix and
  the inspector browser tests pass.
- Version policy: keep Vize, its Vite compiler plugin and TypeScript pinned exactly.
  Bump deliberately and run the frontend, docs and Remake UI fixture checks.
- Report mapper regressions with minimized reproductions at
  https://github.com/ubugeeei-prod/vize/issues and native TypeScript regressions
  at https://github.com/microsoft/typescript-go/issues.
  Evaluate each report for an upstream PR and implement small, understood fixes.
  Link the upstream issue in any temporary workaround. Never silence a
  regression with an untracked exclusion or ignore comment.

## Linting

- Frontend checks run `scripts/lint-custom.ts` and the Vize typecheck.
- The custom lint enforces project rules, including the disclosure primitive,
  test tokens and readability, assertion boundaries, and utility CSS recipes.
- Imports with four or more parent directories use the configured aliases.
  The aliases are declared in the root tsconfig and resolved by Vite
  through `resolve.tsconfigPaths`. Use the domain aliases, `@tests/*` for test
  modules and `@repo/*` for other repository paths. Apply them to Vite glob
  patterns too. Node and Bun tests can use `repositoryPath` from
  `@tests/shared/repository-path.ts` for repository fixtures and scripts.
- Documentation uses VizePress content-root paths for generated includes
  (`<!--@include: @/../.generated/...-->`) and example snippets
  (`<<< @/../examples/...`). The `@/` prefix resolves to `docs/content`
  regardless of the language or article nesting. Regenerate references through
  `bun docs/scripts/generate-references.ts`.
- TypeScript checks unused locals and parameters using the shared tsconfig.
  General-purpose style rules and Vue template lint rules are reviewed in code.
- Run code reviews against the existing conventions, including keyed `v-for`,
  safe template rendering, and the test assertion guidance below.

## Intro video (demo showcase)

- The landing tour is the demo's own `?showcase=1` mode (`src/web/demo/showcase`), so the video is a
  recording of the real UI. After `TIKTOOLS_SITE_ALLOW_DIRTY=1 bun scripts/task.ts site build`, run
  `bun scripts/task.ts site record-intro` (needs `bunx playwright install chromium --only-shell` and
  `ffmpeg`). It writes `dist/intro-video/{intro.mp4,intro.webp,poster.png}`; copy `intro.webp` to
  `assets/` for the README and attach `intro.mp4` to the release.
- The showcase has no animation of its own for view changes: the app's screen transition (below) plays when the
  director navigates. Do not reintroduce `document.startViewTransition`: it crashed headless Chromium inside the
  scaled docs iframe and is missing from older WebKitGTK.

## Site e2e speed

- `playwright.site.config.ts` runs 2 workers (one per CPU), reduced motion, and no tracing or
  failure screenshots. A full run of 200 tests takes about 2 minutes; it was 3.5 minutes before.
- Debugging: `TIKTOOLS_E2E_DEBUG=1` turns tracing, failure screenshots and the `/tmp` review
  artifacts (`qaScreenshot`, `qaWrite` in `tests/site/support/qa.ts`) back on.
  `TIKTOOLS_E2E_WORKERS=n` overrides the worker count.
- A spec that tests motion opts back in (`test.use({ reducedMotion: 'no-preference' })` or
  `page.emulateMedia`). Tests that only need the tour to progress add `pace=4` to the showcase URL.
- Prefer one generated test per case (`for (const id of ids) test(...)`) over a loop inside a test, so
  the two workers share the work and a failure names its case.
- Frame commands (`showcase-goto`, ...) are ignored until the demo reports ready: wait for a rendered
  event (`expectFirstChatMessage`) before sending one.
- While iterating, `bunx playwright test -c playwright.site.config.ts --only-changed[=<ref>]` runs
  only the spec files whose import graph touches the changed files (e.g. a tour definition selects
  `tours.spec.ts`). It cannot see code the browser loads from the built site (demo, landing), so run the
  full suite before committing a frontend change.

## App e2e (`tests/e2e`, fake host)

- The fake host defines `window.ipc`, so the app renders in native-chrome mode: the in-page menu bar is
  hidden and menu actions arrive as pushes. Drive them with
  `emitPush(page, { type: 'shell-menu-action', id: 'locale:es' | 'toggle-sidebar' | ... })`.
- The fake host script that runs in the page lives in `fixtures/host-init.js` (loaded with
  `page.addInitScript({ path })`), so the editor can see it. A stray brace still breaks every spec at once
  (the symptom is a 30 s `waitForFrontend` timeout): check it with `node --check tests/e2e/fixtures/host-init.js`.
- Run the development suite with `bunx playwright test`. Screenshot baselines
  use the diagnostics-enabled production build in the built-app lane. See
  `tests/README.md` for the local screenshot command.

## Shared test tokens

- `tests/shared/` holds the identifiers tests repeat: `RPC` methods, `TOPIC`s, `EVENT_KIND`s, `PLUGIN_ID`s,
  `ACTION_TYPE`s, `ERROR_CODE`s, `ACCOUNT_STATE`s, `FIXTURE_ID`s, `ROUTE`s and `STORAGE_KEY`s. Import them
  (`import { RPC } from '.../tests/shared/index.ts'`) instead of retyping the string. Keep the module
  dependency-free: Playwright loads it in Node.
- `bun scripts/lint-custom.ts` (part of `frontend-lint`) fails a unit test that retypes one of these values.
  Add a new token to its group in `tests/shared` first; `tests/unit/shared/test-tokens.test.ts` pins values
  that mirror production (storage keys) and rejects duplicates.
- E2E specs share `tests/e2e/support/selectors.ts` (`SEL`, `PLUGIN_TITLE`) and `timeouts.ts` (`WAIT_MS`).
  Code that runs inside the page (`page.evaluate`, `addInitScript`, the fake host `host-init.js`) cannot see
  imports, so literals stay there.
- Typing: the tokens are `as const`. When a test needs a wider type (a mutable id, `.includes(method)` on a
  `string`), widen at the use site (`typeId: string = ...`, `[...] as string[]`), not in the token.
- Named pauses and limits: `PAUSE_MS`, `TEST_BUDGET_MS` (`tests/e2e/support/timeouts.ts`) and `LIMIT`
  (`tests/shared/limits.ts`, pinned to production by the token test). A real-time `waitForTimeout` needs a
  named entry that says what it waits for.
- `bun scripts/tools/test-literals.ts [--dir=tests/unit] [--threshold=5] [--fail]` lists what is still repeated. i18n keys,
  DOM attribute names and the fixture data it names are ignored on purpose.


## Readable tests

- `scripts/lint-custom.ts` (part of `frontend-lint`) fails a test with a line over 160 characters or two
  statements on one line. There is no formatter for tests, so write them already broken up: one
  statement per line, one argument or property per line when a call does not fit.
- A test longer than about 40 lines should show its phases: `await test.step('what happens', ...)` in
  Playwright specs, `// Arrange` / `// Act` / `// Assert` (or a plain description of the scenario step) in
  unit tests. Say why the step matters, not what the code literally does. Prefer splitting into separate
  tests when the phases do not share state.
- Titles say the behavior and the condition ("empties the feed when Clear feed is pressed"), not
  "works" or "is idempotent".
- Declare helpers such as `const t = ...` after the imports.
- Tests and test fixtures (`tests/**`, `src/**/testing/**`) use no type assertions or non-null `!` in new code. Only `as const` is allowed by convention. Instead of
  `value as Foo`:
  - annotate (`const data: Foo = JSON.parse(text)`) or use `satisfies`;
  - build complete objects with the builders in `tests/unit/support` (`liveEvent`, `liveAction`, `actionType`,
    `pluginStatus`, `automationEdit`, ...) rather than a partial plus a cast;
  - narrow with a runtime guard: `expectElement` / `toElement` (`tests/unit/support/dom.ts`),
    `parseRecord` / `isRecord` / `propertyOf` (`json.ts`), or VTU generics (`wrapper.get<HTMLInputElement>('input')`);
  - make fakes real: a class that `implements` the interface, `vi.stubGlobal`, `new DOMRect(...)`,
    `createFakeControlClient`; call erased handlers with `Reflect.apply`, and use `Reflect.get/set` for page
    globals inside `page.evaluate`;
  - fix the fixture type once (a generic `onTopic<T>`, `emit(topic, data: unknown)`) instead of every call site;
  - replace `value!` with `defined(value, 'what it is')` from `tests/shared` (throws a readable error when missing);
    inside `page.evaluate` use a guard that throws, because page code cannot import.

## UI design in the app

- For UI design work, open the real screen in the Vite development app.
  Click **Design** in the status bar, then **Inspect component** or search by
  Vue filename and visible label. Use the **Properties** and style tabs or
  drag the right, bottom or corner handle on the selected component. Escape
  cancels a drag. Open **Changes** to copy props and utility classes before
  closing the inspector or changing routes. Both clear the preview.
  Apply the changes to the source and verify them at desktop and narrow widths.
- To expose visual props, follow `BaseButton.vue` and call `useDesignProps`
  behind `designEnabled`. Read the preview only in presentation bindings.
  Keep models, credentials, event handlers and application state out of the
  editor. Localize new field names and choices in all six design catalogs.
- Use the existing Vue primitives and design tokens. Build layouts with utility
  classes in Vue templates or with `@apply` in registered recipes. Use the
  existing [WindRust](https://github.com/RemakeLive/windrust) utility CSS compiler and supported Tailwind or DaisyUI
  utilities. Keep handwritten CSS for behavior the compiler cannot express.
- After changing utility classes or recipes, run `bun scripts/task.ts utility-css`
  and verify the generated styles in the app. Use the desktop development
  session for designs that depend on real providers or native controls.

## Motion

- Tokens live in `src/web/app/styles/tokens.css`: `--duration-fast|normal|slow`, `--ease-out|in`, `--motion-shift`.
  `prefers-reduced-motion` sets every duration and the shift to 0, so CSS and `shared/lib/motion.ts` (which reads the
  tokens for Web Animations) switch off together. Do not hardcode durations in components.
- Screen changes: `AppShell.vue` wraps the kept-alive route view in `<Transition name="screen" mode="out-in">`
  (`layout/screen-transition.css`). New screens fade and settle 8px, from below when moving down the sidebar and from
  above when moving up (`app/model/screen-motion.ts`). Only opacity and transform animate. A page needs ONE root element.
- Sub-tabs: `BaseTabs` slides one accent line under the selected tab and fades the new panel in with
  `shared/lib/motion.ts#enter`, without remounting the slot (state survives).
- Floating UI (menus, listboxes, tooltips, floating panels, toasts): `app/styles/motion.css`. It animates the individual
  `translate` property, because many of these are positioned through an inline `transform`.
- Specs: `playwright.config.ts` runs with `reducedMotion: 'reduce'` so end-state assertions stay instant; a spec that
  tests motion opts in with `test.use({ reducedMotion: 'no-preference' })` (see `tests/e2e/motion.spec.ts`).

## Finding duplicated code

- There is no clone detector in the repo. When asked to DRY, compare files that look alike by hand: normalise lines
  (trim, drop imports and braces), hash windows of 8 lines across `src/web`, and read the groups that repeat in
  more than one file. Ignore generated files, locale catalogs, icon components and fixtures.
- Shared pieces added from the last pass: `AutomationLibraryTable` (events and actions tables), `RecordEditorActions`
  (editor header buttons), `AnalyticsSlotChart` (hourly and weekday charts), `useEventDisplay` (feed card and row),
  `BaseBackButton`, and the `.popup-list` surface in `app/styles/popup.css`.

## Guided tours (shared engine)

- Tours live in `src/web/features/guided-help/tours/` (one module each) and run through `model/coordinator.ts` on the shared dependency-free engine exposed by `@tiktools/plugin-ui/tour`. A step's
  zone (`toolbar`, `tabs`, `list`, `editor`, ...) comes from `model/guide-targets.ts`.
- When a step lands in another zone, or its prepare action changed what is on screen, the popover opens with a
  `.tiktools-guide__note` ("Now in: Editor", "Back to: List"). The copy is in `controlCopy` (`model/define-tour.ts`), six locales.
- The progress counter counts only steps that apply. A step skipped because it is unavailable or its target is missing leaves
  the total, and the next popover says how many were skipped.
- A route change or an open dialog does not end a guide silently: the coordinator reports a `GuidePause` through
  `onPausedChange`, `pausedGuide` holds it and `GuidePausedNotice` (mounted in `AppNotifications`) offers "Resume", which
  reopens the step it stopped on. The user closing the guide never produces a pause.
- Coverage: `tests/unit/web/features/guided-help` (coordinator, contract, notice) and `tests/site/tours.spec.ts`, which walks
  every demo tour step by step. `cloudOverlays`, `backup`, `backupRestore` and `rankings` are not in the demo, so only the
  unit contract covers them.
- Docs coverage: `bun docs/scripts/check.ts` fails when a demo tour is not embedded (`<TourFrame id="...">`) in at least one
  article of every locale. Add the embed to the article of that feature, then run `bun docs/scripts/record-review.ts user/<article>.md`.
  Do not add embeds to `user/live/feed.md` or `user/first-live.md`: the landing learning paths expect exactly one and two
  demo panels there (`tests/site/interactive-guides.spec.ts`).
