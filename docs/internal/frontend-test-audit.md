# Frontend test audit — 2026-12-16

Full audit of the frontend test suites (Vitest unit, app Playwright E2E,
site Playwright E2E, and the Bun script tests on the fast gate), with the
optimizations that were verified and applied in the same change, and the
remaining proposals ranked by value/risk.

## Method

- Four independent reviewers, one per subsystem (unit web entities/features/
  pages, unit shared/automation/demo/widgets, app E2E, site E2E + Bun/CI
  tests), following the multi-reviewer rule in `AGENTS.md`.
- The lead re-verified every implemented claim against the code (empty
  bodies, production timer mechanisms, id-set equality, import usage)
  before editing. Two reviewer proposals were rejected after verification;
  see "Kept on purpose".
- All heavy runs were executed strictly sequentially (14 GiB RAM machine;
  see `AGENTS.md` resource constraints). No parallel heavy shells.

## Baseline inventory (before this change)

| Suite | Files | Tests | Runner / workers | Measured |
|---|---|---|---|---|
| Vitest unit (`vitest.config.ts`, `vmThreads`, `isolate:true`) | 294 | 1,860 | local pools | 31.45 s (`tests 48%`) |
| Vitest widgets (`vitest.widgets.config.ts`) | 1 (`*.vitest-case.ts`) | 5 | second Vitest process | startup only |
| App E2E (`playwright.config.ts`) | 22 specs | 84 | 1 worker, serial | ~2.5 min (AGENTS.md) |
| Site E2E (`playwright.site.config.ts`) | 7 specs | ~200 generated | 2 workers, fullyParallel | ~2 min (AGENTS.md) |
| Bun script tests (`tests/bun`) | 43 | — | `bun test --parallel=2` | part of fast gate |

No `test.only`, `test.skip` (outside platform-gated bun lane tests), or
`fixme` anywhere in the frontend suites. Real-time `waitForTimeout` exists
only in `tests/e2e/live-lifecycle.spec.ts` (heap settle, justified) and,
before this change, `tests/e2e/plugin-webview.spec.ts` (removed below).

## Applied in this change

### Unnecessary tests deleted (verified vacuous, tautological, or duplicated)

| Finding | Evidence | Effect |
|---|---|---|
| Empty test `parses the demo fragment param` with an empty body in `tests/unit/widgets/shared/config.test.ts` | Passed vacuously; whole `demo mode` describe removed | −1 test, −5 lines |
| `falls back to dark when the OS preference is unavailable` in `app-theme.test.ts` asserted only `['dark','light']).toContain(systemTheme())` | Passes for either theme; pins nothing | −1 test |
| `expect(demoTutorialIds).toEqual(Object.keys(demoTourScenarios))` in `tests/unit/demo/tours.test.ts` | Restates `demoTutorialIds = Object.keys(demoTourScenarios)` (`src/web/demo/tours.ts:44`) definitionally; kept the real `not.toContain('backup')` exclusion | −1 assert |
| `tests/unit/web/features/connection-controls/ui/ConnectionControls.test.ts` (whole file) | The page integration test (`ConnectionsPage.test.ts:131`, same connecting/retrying states, cancel enabled, click → disconnected) and `AppStatusBar.test.ts:35` already cover this presentational component at stronger layers | −1 file, −2 tests |
| App E2E `navigation.spec.ts` boot test | Near-verbatim duplicate of `accessibility.spec.ts` navigation test (same nav role, links, `aria-current`); its unique asserts (feed-empty visible, `frontendReady`) folded into the accessibility test | −1 browser boot (~3 s) |
| App E2E keyboard pop-out test in `accessibility.spec.ts` | Same boot/state/asserts as `plugin-webview.spec.ts` pop-out test, different input modality; folded in as focus+Enter step after the click case (polls for a second `plugin-ui-open`) | −1 browser boot + iframe load |
| App E2E option-error status test in `accessibility.spec.ts` | `plugin-pages.spec.ts:136` already boots the identical state and asserts the same `getByRole('status')` text | −1 browser boot |
| Dead `PAUSE_MS` tokens `replayGap`, `transitionEnd`, `pastSubscriptionAlert` (and `foreignEvent`, see below) in `tests/e2e/support/timeouts.ts` | Referenced nowhere after the sentinel change | −4 tokens |

### Slow patterns replaced (real sleeps → fake timers / end-state waits)

Production code in every case schedules through `setTimeout` windows, so
fake timers preserve semantics while removing wall-clock and flake margin:

| Site | Before | After |
|---|---|---|
| `points-state.test.ts` (4 sites) | 4 × real 120 ms waits for `AWARD_COMMIT_MS=100` | `vi.useFakeTimers()` + `advanceTimersByTimeAsync(120)`; file now runs in 60 ms total |
| `automation-state.test.ts` 10k-run test | real 120 ms for the 100 ms run-buffer commit (`automation-run-buffer.ts:38`) | fake timers |
| `lifecycle.test.ts` 100-remount test | real 250 ms past the 200 ms `scheduleRefresh` debounce | fake timers |
| `view-state.test.ts` debounce tests | real 45 ms + 5 ms | fake timers, sync tests |
| `plugin-webview-host.test.ts` admission test | real 20 ms past the 5 ms `requestTimeoutMs` | fake timers |
| `tests/unit/demo/runtime/host.test.ts` feed test | fixed real 120 ms sleep | `vi.waitFor` on the feed end-state (feed scheduling is rAF-based, so fake timers do not apply) |
| `tests/e2e/plugin-webview.spec.ts` foreign-event negative check | `waitForTimeout(PAUSE_MS.foreignEvent)` 300 ms | sentinel: emit a legitimate `sentinel.state` event after the foreign one and await its arrival in the frame; FIFO delivery proves the foreign event was already processed and rejected. Deterministic, no pause |

Remaining real `setTimeout(0)` yields in `live-feed-state.replay/batching`
tests mirror the rAF fallback in `feed-frame.ts`; they are macrotask
flushes, not sleeps, and stay.

### Structural: one Vitest process instead of two

`vitest.widgets.config.ts` existed to run exactly one file
(`behavior-samples.vitest-case.ts`, 5 pure-logic tests) in a second Vitest
process on every fast-gate and CI run. The file is renamed to
`.test.ts` and runs under the main `vitest.config.ts` (verified: passes
under `vmThreads` like everything else; it needs no DOM beyond happy-dom).
Removed: `vitest.widgets.config.ts`, the third `fastSuiteCommands` entry
and `WIDGETS_VITEST_CONFIG` export in `scripts/lib/test-runner.ts`, the
lint-list entry in `scripts/task.ts`, and updated the pinned expectations
in `test-runner.test.ts`, `frontend-ci-execution.test.ts`, plus
`tests/README.md`.

### Site E2E: every demo tour was loaded three times

`tours.spec.ts` loaded each of the 27 demo tours via (1) a catalog-launch
loop over `demoTutorialIds`, (2) a `?tour=` URL loop over the same ids,
and (3) per-tour catalog-launch walkthroughs. All 27 ids are already
walked through the catalog in loop (3) (verified against
`demoTutorialIds` from `src/web/demo/tours.ts`). Loop (1) is deleted; its
unique dismissal assert is folded into every walkthrough close via a
shared `closeAsDismissed` helper (9 sites), and scenario preparation
itself remains pinned by the menu-catalog test. The `?tour=` loop (2)
stays: direct-URL entry and the not-completed storage contract are unique
to it. Result: 85 → 58 tests in `tours.spec.ts`, 47.5 s on 2 workers.

### Measured results

| Suite | Before | After |
|---|---|---|
| Vitest unit (main config) | 294 files / 1,860 tests, 31.45 s, plus a separate widgets Vitest process | 294 files / 1,861 tests (widgets 5 folded in; 4 vacuous/duplicate tests removed), 28.20 s, one process |
| Targeted timer files | points-state alone carried ~480 ms of sleeps | points-state 60 ms; all 9 touched files pass in 1.97 s |
| App E2E (3 touched specs) | 8 tests incl. 3 duplicate boots | 5 tests, 20.7 s; ~9 s of boots removed per full run, plus the 300 ms pause |
| Site `tours.spec.ts` | 85 tests (27 redundant loads) | 58 tests, 47.5 s |
| `bun scripts/task.ts frontend-lint` | — | clean (oxlint-vize 0 findings, custom lint, Vize typecheck) |

Net diff: 22 files, +97/−175 lines (plus this report), no production
source changes.

## Kept on purpose (reviewer proposals rejected after verification)

- `tests/unit/web/entities/plugin/lib/plugin-install.test.ts` (9 lines):
  one `toEqual` on `pluginPickerOptions`, but that object is the contract
  handed to the native media picker (`mode`, `kind`, `extensions`); same
  category as `backup-name.test.ts` (120-char limit), which also stays.
- Tiny single-test files that pin real contracts: `format-bytes.test.ts`
  (negative clamp, 1024 threshold, decimals), `intl.test.ts` (zh→zh-CN /
  jp→ja-JP guard against silent English fallback), `live-identity.test.ts`
  (u64 ids, scope separation, missing-id nulls), `context-instance.test.ts`
  (64-char bound), `canonical-json.test.ts` (SHA-256 vectors, unsafe-int
  throw), `test-tokens.test.ts` (deliberate cross-source pin of storage
  keys). Small ≠ unnecessary here.
- Generated/contract loops that are the point of the test: tour registry
  × locale coverage (`coordinator.registry`, `guide-contract`),
  `filter-corpus` (shared Rust corpus), settings/i18n catalog equality,
  10k-emit coalescing tests and 100-cycle disposal loops (boundedness and
  leak-freedom signals, not performance tests).
- App E2E vs site E2E overlap is **not** redundancy: the site suite
  exercises the demo runtime (`src/web/demo`), the app suite the real
  `window.ipc` boundary through the fake host. Deleting app E2E on site
  coverage would lose the real-boundary path.

## Remaining proposals (ranked; not implemented)

### P1 — App E2E parallelism (largest wall-clock lever, needs an A/B run)

`playwright.config.ts` pins `workers: 1, fullyParallel: false`; CI
overrides `--workers=3` (file-level parallelism only), so
`screenshots.spec.ts` (13 boots) and `live-lifecycle.spec.ts` (120 s
test budgets) are the critical path. Proposal: env-driven workers
(default 2 locally per the 12 CPU / 14 GiB constraint), `fullyParallel:
true`, with `live-lifecycle` kept serial (CDP heap numbers distort under
load). Isolation looks favourable (per-test fake host, per-page fixture
routes). Expected: roughly halved wall-clock at 2 workers. Risk: memory
pressure on this machine — measure before merging; do not exceed 3.

### P2 — App E2E: deterministic fonts only where pixels are asserted

`installDeterministicFonts` + `document.fonts.load` run in all 84 app E2E
tests (`tiktools-host.ts:264,358`), but only `screenshots.spec.ts` needs
pixel-stable fonts. Making fonts opt-in per test removes a route
registration, CSS injection per frame, and two font-load round-trips from
~70 tests. Verify the 2–3 layout-sensitive specs (narrow-layout explores,
CJK mobile overflow) by A/B before merging.

### P3 — App E2E: consolidate the screenshots spec by state

`screenshots.spec.ts` boots 13 times with identical skeletons;
`sonicboomConnectedState()` alone is booted 3×. Group by state with
sequential `test.step` captures in one boot (−2 boots there, −1 for the
feed pair), and table-drive the rest. Semantic asserts inside largely
re-prove `connections`/`plugin-pages` specs via the same fixture states.
Risk: one failing capture hides later shots — `test.step` per shot
mitigates (pattern already used in `feed.spec.ts`).

### P4 — App E2E: trim remaining cross-layer duplicates

- `cjk-locales.spec.ts`: 2 boots + 2 reloads for one behaviour, plus two
  never-asserted `/tmp` screenshots. Keep `zh` end-to-end (the `jp→ja`
  migration is already unit-pinned in `locale-preference.test.ts`), assert
  `ja` labels at unit level only.
- `settings-areas.spec.ts`: legacy redirects re-prove the pure redirect
  map in `legacy-settings.test.ts`; keep only the save-through-contract
  value, slim the rest.
- `automation-editor.spec.ts`: full conflict flow runs in en + es; the es
  boot could assert only the localized strings or switch locale mid-test
  via `emitPush` (as `feed.spec.ts` does).

### P5 — Site E2E structure

- Split loop-inside-one-test cases into generated per-case tests
  (AGENTS.md rule, and it parallelizes): `design.spec.ts` 7-route loop,
  `documentation.spec.ts` all-articles hreflang loop, `tours.spec.ts`
  vars+changes combined test (2 walks, 1 test).
- `interactive-guides.spec.ts`: installation-tabs keyboard and
  release-card filtering are locale-invariant but run ×6 locales; run
  structure in `en` only, keep per-locale for copy-sensitive cases.
- `documentation.spec.ts:56,81,363` are pure-Node tests inside the
  browser suite (no `page` fixture) duplicating `docs/scripts/content`
  and CI's docs check; move to Bun/docs tests and free the browser
  workers. The per-article hreflang loop is better pinned at build time.
- `demo.spec.ts` component-family loop: 17 tests × 3 preview states
  asserting only visibility/no-crash. Sample 2–3 families with a real
  state assertion in E2E; move render-all to a unit mount of
  `ComponentCatalog` (currently has no unit coverage).
- `showcase.spec.ts`: the embed-mixing rejection is already unit-pinned
  (`tests/unit/demo/showcase.test.ts`); the full recording replay is the
  slowest site test — asserting `data-showcase-done` without collecting
  every visited tip keeps the DOM wiring proof at a fraction of the cost.

### P6 — Vitest unit: merge tiny files under `isolate:true`

36 of 162 files in `tests/unit/web` are <50 lines; each pays isolated
module + happy-dom setup (`environment 55%` of the small focused run).
Merge by entity where tests share no state (analytics lib trio, plugin
lib pairs, cloud-bundles/integrations api pair, live-event lib trio).
Measure before/after; this is the largest remaining structural saving in
the unit suite but touches many files, so it wants its own change.

### P7 — Vitest unit: table-drive and builder consolidation

Verified duplication worth ~200 lines when done, low risk each:

- Widget alert controllers: `follow`/`share`/`subscribe-controller.test.ts`
  repeat the same four tests and identical `setup()`; the three prod
  classes are ~19-line subclasses of `AlertController`, which has no
  direct test. One table-driven suite over the base + per-subclass
  predicate tests (~120–150 lines).
- `account-store.test.ts`: 24 tests rebuild the same RPC dispatch inline;
  extract a `fakeCloudHost` builder into `tests/unit/support` (~80–120
  lines).
- `library-journal.test.ts` "applies directly" family (4 tests differing
  in one flag) and coordinator task-completion matrix (5 tests) → `it.each`.
- `library-import.test.ts` stale-context triple → `it.each` with a
  `mutate` column; trim `CloudLibrary.test.ts` UI tests that re-prove the
  entity-layer import flow.
- i18n catalogs: three `it.each(locales)` passes in `catalogs.test.ts`
  re-import and re-flatten per locale; merge into one pass with the
  reference flatten hoisted.
- Local fixture builders duplicating `tests/unit/support` (`liveEvent`,
  `liveAction`, `pluginStatus`): hand-rolled `LiveAction`/`LiveEvent` in
  `library-journal`, `rule-profiles-store`, `automation-records`;
  `DisplayEvent` builders ×4; viewer builders ×5. Drift-resistance value
  more than lines.
- Literal catalog pins that restate their source: `i18n.test.ts` locale
  words, `test-message.test.ts` hardcoded catalog strings (import from
  `locales/en|es.ts`), `host-messages/catalogs.test.ts` two literal pins
  beside a keys-equality assert, `pairing.test.ts` hand-listed message
  keys (derive from the catalog — the list silently misses future keys),
  catalog HEAD-count asserts in `event-registry.test.ts`/`test-events`
  (keep the set-equality invariant, drop the counts or accept them as
  published-contract guards explicitly).

### P8 — Vitest unit: mount-heavy page tests (highest risk, measure first)

Full-page mounts per test dominate page-test time (`PluginsPage.list`
22×, `SyncPanel` 22×, `ConnectionsPage` 18×, `AutomationsPage.editor`
18×…). Reusing one wrapper per `describe` for state-independent asserts
could save 30–50 % of page-test time, but view-state leakage is exactly
what some of these tests probe (e.g. `PluginsPage.list:18` fresh-mount
behavior). Only apply where the test does not itself assert fresh-mount
state, and measure per file.

### P9 — CI test-shape test

`tests/bun/scripts/frontend-ci-shape.test.mjs` regex-pins
`scripts/ci/frontend-ci.ts` source (argv, `Promise.allSettled`, exit code)
that `frontend-ci-execution.test.ts` already proves behaviourally with a
stubbed bun. Move the argv pins (`--workers=3`, `--outDir`,
`--update-snapshots=none`) into the stub's recorded argv; keep the
workflow-YAML asserts, which execution cannot cover.

## Suggested order for the remaining work

1. P1 (parallelism A/B) and P2 (fonts opt-in) — biggest E2E wall-clock.
2. P3/P4 — boot consolidation (~10–15 % at 1 worker).
3. P5 — site generated-test splits (parallelism + readable failures).
4. P6/P7 — unit merges and builders (own change, measured).
5. P8/P9 — only with per-file measurements.

## Implementation addendum (P1–P9)

Follow-up change implementing the proposals above. Outcomes:

- **P1 done.** `playwright.config.ts` is env-driven (`TIKTOOLS_E2E_WORKERS`,
  default 2), `fullyParallel: true`; `live-lifecycle.spec.ts` runs under
  `test.describe.serial` (CDP heap numbers distort under load). CI already
  passed `--workers=3`. Full app E2E: 77 passed in 83 s (was ~2.5 min at
  1 worker serial).
- **P2 done.** Deterministic fonts are opt-in (`fonts: true` on
  `installFakeHost`/`openApp`); only `screenshots.spec.ts` pays for them.
  Full-suite run passed with fonts off everywhere else, including the
  narrow-layout and CJK mobile-overflow specs.
- **P3 done (sonicboom group).** The three `sonicboomConnectedState()`
  captures share one boot via `test.step`s; screenshot basenames unchanged
  (13 → 11 tests). The three `webviewPageState()` captures keep separate
  boots: they differ by theme/locale init, so sharing means a reload.
- **P4 done.** CJK loop keeps `zh` end-to-end (the unasserted `/tmp`
  screenshots deleted; `ja` pinned by the jp test + unit locale tests);
  settings plugin-redirect test slimmed to landing-only (redirect map is
  unit-pinned); automation-editor `es` boot now pins the localized
  comparison strings + mobile overflow only, full flow runs in `en`.
- **P5 done, one deviation.** Design landing loop is one generated test
  per route (+ separate dark-mode test), retired/iframe/first-chat asserts
  dropped there (owned by interactive-guides). `documentation.spec.ts`:
  the two pure-Node metadata tests deleted (covered by
  `docs/scripts/check.ts` — verified green — and `content.test.ts`), the
  hreflang loop split into one generated test per locale. The
  bundle-scan test stays in the browser suite: the fast gate runs before
  the site build, so a Bun-side copy would skip in CI exactly when it
  matters. Interactive-guides: installation-tabs and release-card tests
  run in `en` only; focused-panels loop split per panel. Demo component
  families: the 17×3 state-cycling E2E loop replaced by one sampled
  real-state test (buttons Disabled/Loading) plus a new unit suite
  (`tests/unit/demo/component-examples.test.ts`, 19 tests) mounting every
  example in normal/disabled/loading and pinning family parity. Showcase:
  recording replay and embed-mixing tests deleted (unit-pinned in
  `tests/unit/demo/showcase.test.ts`); autoplay-to-inspector and
  reduced-motion DOM tests remain. Tours combined vars+changes test split
  per tour.
- **P6 done (same-directory groups).** analytics lib trio →
  `analytics-lib.test.ts`, plugin lib pair → `plugin-lib.test.ts`,
  live-event lib trio → `live-event-lib.test.ts` (8 files → 3). The
  cloud-bundles/cloud-integrations API pair stays split: merging across
  entities breaks the src-mirror layout for ~50 ms. Focused-run duration
  is startup-dominated either way; the saving is fewer isolated setups in
  the full run (288 files now).
- **P7 done, with two evaluated keeps.** Widget alert controllers are one
  table-driven suite (`alert-controllers.test.ts`, 18 tests — subscribe
  gained the queue case) plus per-kind predicate describes. Account-store
  harness + `signedOutStatus` moved to `tests/unit/support/cloud-host.ts`
  and reused by the capability-guard test (the in-file harness already
  existed; a declarative rewrite of 24 tests was not worth the churn).
  Library-journal direct-apply family is now a case table; library-import
  stale-context triple is row-driven; the duplicate CloudLibrary
  account-change test deleted (entity suite owns it). i18n catalogs run
  one pass per locale with the reference flatten hoisted; literal pins
  trimmed in `i18n.test.ts` (te() + lang), `test-message.test.ts` (values
  imported from the real catalogs), host-messages (pins beside keys
  equality deleted), and pairing keys are derived from a new
  `pairingMessageKeys` export instead of a hand-listed copy. Viewer and
  DisplayEvent builders live in `tests/unit/support/viewers.ts` /
  `display-event.ts`; journal/records/profile-store locals delegate to
  `liveAction`. Kept deliberately: registry count asserts (31/21/41, 13)
  — they are the only guard against shrinking the published trigger/test
  contract from both sides at once, which set-equality cannot catch; and
  the coordinator completion matrix stays individual tests (each row is a
  distinct fencing setup: task-state ref, throwing reader, informational
  tour — a table would obscure exactly what they pin). The declarative
  descriptor repetition from the audit no longer exists (single `valid`
  fixture + spreads).
- **P8 measured per suite; applied only where isolation allows.**
  Baseline durations (multi-file run): AutomationsPage.editor 4,326 ms/17,
  SyncPanel 3,747/29, AutomationsPage.library 3,479/13, PluginsPage.list
  3,180/22, PointsPage 1,999/9, ConnectionsPage 1,872/15, FeedPage
  1,753/17, AnalyticsPage 1,414/13, OverlaysPage 1,220/7, SettingsPage
  876/7 (tests only).
  - **SettingsPage: applied.** Its section state is route-derived, so one
    shared mount plus `router.push` resets are sufficient; capability-
    announce and locale-switch tests still mount fresh (mount-time
    capability refresh / persisted locale). Mounts 14 → 6; alone-run
    tests 560 ms → 440–497 ms across runs, all green.
  - **AutomationsPage.editor: A/B tested, reverted.** A tracked-mount
    fixture (replacing `enableAutoUnmount`, which unmounts beforeAll
    wrappers after the first test) plus a `resetMountPage` helper
    (discard/back, host snapshot + revisions restored, calls cleared,
    tab/search/sort restored on both record tabs, runs unfolded, store
    refreshed) made all 17 tests pass on a shared wrapper — at 2,649–2,722 ms
    alone vs 2,645 ms baseline alone. Reset overhead equals mount cost;
    no measured benefit, so the experiment was reverted. The multi-file
    4,326 ms was worker contention, not mount cost.
  - **SyncPanel: unsafe.** Each test's fake adapter (spies + capability
    set) is baked in at `open()`; checked/expanded/menu state is the
    assertion surface.
  - **ConnectionsPage / PointsPage / PluginsPage.list / library: unsafe.**
    Mount arguments (connection status, announce/provider lists,
    failConnection, sync account, `?view=` queries) are baked into the
    fake-client closure or capability store per test, and tests mutate
    the connection/points stores and host records through real flows.
  - **AnalyticsPage: unsafe-uneconomic.** Plain mounts share data, but
    metric selection, range span, active tab and contributor search are
    component refs seeded at mount; resetting them needs four UI
    interactions per test — the editor A/B shows that eats the saving.
  - **OverlaysPage: unsafe.** The fake's document list is a closure
    mutated by delete/save tests, with no reset handle; editor textarea
    state is component-local.
  - **FeedPage: unsafe.** Per-test direct mounts seed the live-feed store
    differently and tests drive view/filter/search/inspector state.
  Revisit only if a suite gains a cheap, total reset (route-derived
  state, as in SettingsPage).
- **P9 done.** `frontend-ci-shape.test.mjs` source-regex block deleted
  (workflow-YAML asserts kept); the stub records argv and
  `frontend-ci-execution.test.ts` asserts the browser-lane contract
  (`--workers=3`, `--outDir` + e2e cache path, `--update-snapshots=none`,
  no `--grep`/`continue-on-error`) from recorded argv.

Final verification (all sequential): Vitest 288 files / 1,868 tests in
19.41 s; `frontend-lint` clean; Bun suite 429 pass / 4 skip; app E2E 77
passed in 83 s; site E2E 163 passed in 2.0 min; `docs/scripts/check.ts`
green. Total diff: 74 files, +1,480/−1,306 (including this report).

### Review follow-up (five-reviewer pass over this PR)

Independent reviewers found no blocking defects in the consolidations
themselves, but caught real weaknesses in the new tests, fixed here:

- The E2E sentinel negative assert was vacuous: the plugin fixture frame
  overwrote `#events` per event, so a leaked foreign event would be
  hidden by the later sentinel. The fixture now accumulates events (with
  an escaped `\\n` for the served script), making the assert meaningful.
- The deleted CloudLibrary stale-import test was the only coverage of the
  UI adapter deriving stamp/identity from the real account store (the
  entity suite bumps state by hand); restored with its hold plumbing.
- Fake-timer conversions gained `afterEach` real-timer restores so a
  failure cannot poison later tests in the same file; SettingsPage's
  shared mount gained an `afterEach` section reset for the same reason.
- `metadataErrors` now rejects present-but-invalid navigation `order`
  (absent stays valid — 108 real articles omit it) and a `docId` that
  diverges from the English source, with `content.test.ts` cases.
- The frontend-CI stub records argv one argument per line; execution
  asserts exact flag lines and `--outDir` adjacency. The shape test
  regained pins for what execution cannot exercise (serial selector
  branch, shared-builder call site, no fabricated `GITHUB_ACTIONS`).
- Tours exclusion test covers all four non-demo ids; the app-theme
  fallback is now tested for real (no `matchMedia` → dark, light
  preference → light); component-example mounts assert declared
  `data-state` and the empty/error states; design's root landing keeps
  its retired/iframe/first-chat asserts; `closeAsDismissed` also asserts
  the guide button re-enables; the showcase record-mode done flag gained
  a shortened pace-8 browser replay; the automation-editor spec keeps
  deterministic fonts for its tight overflow assert.

## Verification evidence (first change)

- `bun x --no-install vitest run` — 294 files / 1,861 tests passed, 28.20 s.
- Focused timer/merge files (9 files) — 70 passed.
- `bun x --no-install playwright test tests/e2e/accessibility.spec.ts
  tests/e2e/navigation.spec.ts tests/e2e/plugin-webview.spec.ts` — 5 passed.
- `bun x --no-install playwright test -c playwright.site.config.ts
  tests/site/tours.spec.ts` — 58 passed, 47.5 s.
- `bun test tests/bun/scripts/lib/test-runner.test.ts
  tests/bun/scripts/frontend-ci-execution.test.ts` — 43 passed.
- `bun scripts/task.ts frontend-lint` — clean.
