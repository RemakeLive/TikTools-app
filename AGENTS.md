# Agent notes

Concise operating guidance for coding agents in this repository. Follow current
source and existing conventions when they differ from a stale note. Scale the
process to the risk of the change: these are strong defaults, not a contribution
gate. Rules enforced by CI or lint still apply, and the non-negotiables are
safety, privacy, preserving other people's work and honest evidence.

## Git, authorship and language

- Human-written, AI-assisted and AI-generated contributions are welcome.
  Authorship is transparency metadata, not a reason to accept or reject code.
- Never add `Co-Authored-By` or any other agent co-author trailer to commits.
  Commits carry no agent attribution; disclosure belongs in the issue or PR body.
- When AI helps create or materially edit a GitHub issue or pull request,
  include or update this disclosure in the body:

```markdown
## Disclosure

- [x] AI assistance or generation was used for this change.

**Agent used:** <!-- Devin, Codex, another tool, or several -->
**Model used:** <!-- Exact model/version exposed by the tool; list all models used -->
**Mode:** <!-- automated | human-assisted -->
```

- Fill `Model used` from the tool or session metadata; never guess or write
  `Unknown`. If the exact model is not exposed, state that fact with the tool
  name (for example, `not exposed by Codex CLI`). `automated` means the agent
  submitted it; `human-assisted` means a human reviewed and sent it. Update the
  disclosure when later commits use another model. Human-only contributions do
  not need this section.
- Use English by default for commits, pull requests, code comments and
  agent-facing documentation. Other languages are appropriate for localized
  content, quotations, user-facing copy or explicit requests.
- Prefer English for new GitHub issues so maintainers can triage them. When
  editing a non-English issue, preserve its meaning, code blocks, identifiers,
  links, labels and checklists; add or update an English version when practical
  without deleting quoted original reports.

## Reviews and collaboration

- Scale review effort to risk. For substantial or risky reviews, independent
  passes are useful: fast exploration can locate code and call sites, while a
  deeper pass can focus on correctness. Findings should include file/line
  evidence and regression cases; the person or agent coordinating the work
  verifies them before applying fixes.
- CodeRabbit, Devin Review and similar bots are optional input, not approval
  gates. Before finishing pull-request work, triage CI results and human/bot
  feedback; fix actionable in-scope findings or explain why they do not apply.
- Inspect `git status` before editing. Preserve user and other-agent work, and
  do not overwrite unrelated pending changes to make a cleanup look consistent.

## Verification and local resources

Read [CONTRIBUTING.md](CONTRIBUTING.md), [tests/README.md](tests/README.md) and
[scripts/README.md](scripts/README.md) for detailed workflows. Use
`bun scripts/task.ts <task>` for project tasks. Common entry points:

- Install: `bun ci`.
- Fast tests: `bun run test`; targeted: `bun run test web <filter>`,
  `bun run test bun <area> [filter]` or `bun run test rust <crate> [filter]`.
- Frontend: `frontend-lint`, `frontend-build` and `frontend-typecheck:vize`.
- Contracts: `contracts --check` (or the `bun run check` shortcut). This checks
  generated automation-contract drift; it is not the whole verification suite.
- Rust: `rust-lint`, or `rust <cargo args>` for the wrapped Cargo passthrough.
- Docs/site: lives in [RemakeLive/remakelive-studio-site](https://github.com/RemakeLive/remakelive-studio-site) (`docs:check`, `site:build` there). This repo: `demo build` plus `scripts/build/generate-site-artifacts.ts` for the published `api/v1/` snapshot.

- Start with focused checks, then run the gates relevant to the changed area.
  A filter that matches zero tests is not evidence. Report the commands run,
  their results and any environment limits.
- Prefer the task runner's Rust commands over raw Cargo in this workspace: the
  wrapper handles platform linkers, cache configuration and Forge experiments.
- The primary maintainer machine has only 14 GiB RAM. There, run heavy checks
  (frontend lint, Vitest, Cargo tests/builds and contract generation) one at a
  time and prefer the lightest sufficient verification when OBS or other heavy
  applications are open. On other machines, choose parallelism within the
  available memory rather than treating this as a universal limit.
- `bun run tiktools <args>` forwards to `target/debug/tiktools` and preserves
  its exit code. It builds the binary only when missing; after editing Rust,
  rebuild explicitly with `bun scripts/task.ts rust build -p tiktools-cli`.
  Control commands need a running host (`bun run tiktools host --ipc` for a
  headless one). Do not symlink or `cargo install` this binary as a substitute
  for the checkout under test.

## Boundaries, security and dependencies

- Never commit or publish session cookies, tokens, API keys, private keys,
  `.env` files, credentials, unsanitized captures or local databases. Keep
  secrets out of logs, tests, issues and pull requests.
- Preserve the typed control surface, host capability discovery, ownership
  boundaries and durable receipt recovery. A new command ID must not silently
  repeat an uncertain effect.
- Update canonical contracts and regenerate derived output together. Do not
  hand-maintain duplicate RPC or event schema tables.
- Generic host code should discover plugin manifests rather than import named
  plugins. Plugin implementations and their tests belong to the external
  plugin repository unless they are shared host/runtime behavior.
- Frontend code uses `src/web/shared/api/` and shared UI primitives; do not
  recreate the retired `src/web/platform` layer. Demo behavior uses fictional
  fixtures and must not depend on real accounts, production requests or
  effectful plugin execution.
- Keep browser-compatible features usable in the demo. Prefer a safe local
  preview for plugins. Keep unsupported controls visible, explain the limitation
  alongside them and link to the desktop app when appropriate.
- Dependency changes are deliberate, pinned and reflected in the committed
  lockfiles. Do not change dependencies or lockfiles for unrelated work.

## CI maintenance and upstream reporting

- CI/toolkit maintenance is tracked in
  [RemakeLive/remakelive-studio#159](https://github.com/RemakeLive/remakelive-studio/issues/159);
  Rust test-suite and CI optimization in
  [#161](https://github.com/RemakeLive/remakelive-studio/issues/161). Prefer one
  workflow per pull request so measurements stay attributable, and record
  before/after durations. A slower or equal replacement is not an optimization
  merely because it is newer. Forge is the separate Rust codegen backend, not
  the name of this maintenance process.
- Do not silently suppress a regression or divergence with an ignore comment,
  lint exclusion, timeout bump or dependency pin. When the cause is outside
  the current scope, either fix it, create/link a `pending` issue (plus
  `ci-maintenance` when applicable), or explicitly report why no tracking is
  needed. Link upstream reports when the cause belongs to another project.
- Report suspected vulnerabilities privately through the responsible project's
  security policy or private vulnerability reporting. Keep sensitive details
  out of public issues and pull requests until disclosure is coordinated.

## Frontend, UI and documentation

- `frontend-lint` runs the upstream URL audit, `scripts/ci/lint-custom.ts` and the
  Vize typecheck. `frontend-typecheck:full` is an alias for
  `frontend-typecheck:vize`.
- Keep Vize, its Vite plugin and TypeScript pinned exactly; bump them
  deliberately and run frontend, docs and Remake UI fixture checks. Treat
  `package.json` and the lockfile as the source of truth. When the pinned
  artifact is 0.924.0-15027.1, it is a backport carrying
  [vize#15027](https://github.com/ubugeeei-prod/vize/pull/15027) for the
  development inspector (RemakeLive Studio #425); return to a normal upstream release
  only when it contains that fix and the inspector browser tests pass. Report
  [Vize mapper regressions](https://github.com/ubugeeei-prod/vize/issues) and
  [native TypeScript regressions](https://github.com/microsoft/typescript-go/issues)
  with minimized reproductions, and link the report from any temporary workaround.
- Imports traversing four or more parent directories use the configured
  aliases: domain aliases, `@tests/*` for tests and `@repo/*` for other
  repository paths, including Vite glob patterns. Node/Bun tests can use
  `repositoryPath` from `@tests/shared/repository-path.ts`.
- Documentation, its VizePress includes/snippets and generated references
  live in RemakeLive/remakelive-studio-site. Component references there render from
  the pinned `api/v1/site-api.json` snapshot this repo publishes; refresh
  it with `bun scripts/build/generate-site-artifacts.ts` after changing
  demo tours, showcase steps or documented component APIs.
- For UI design, use the development app's **Design** inspector and copy the
  previewed props/classes back into source before closing it. Follow
  `BaseButton.vue` for visual props: `useDesignProps` behind `designEnabled`,
  presentation bindings only, and no models, credentials, handlers or application
  state in the editor. Localize new design fields in all six locale catalogs.
- Build UI with existing Vue primitives, design tokens and the WindRust utility
  CSS system; after changing utilities or recipes run
  `bun scripts/task.ts utility-css`.
- Motion tokens live in `src/web/app/styles/tokens.css`; do not hardcode
  durations in components. Route pages need one root element for the screen
  transition, and reduced-motion tests are the default unless a spec opts in.
  In Vue review, check keyed `v-for` usage and safe template rendering.

## Tests

- Import repeated identifiers from `tests/shared/` instead of retyping them;
  add new shared tokens there first. Keep that module dependency-free and its
  tokens `as const`; widen types at the use site when needed. Page-side code
  (`page.evaluate`, `addInitScript`, fake-host scripts) cannot import test
  modules, so literals remain acceptable there. Use named pauses and limits
  rather than unexplained real-time waits.
- Write readable tests: one statement per line, behavior-and-condition titles,
  and visible phases (`test.step` or Arrange/Act/Assert comments) for long
  scenarios. `lint-custom` enforces test line length and repeated-token rules.
- New tests and fixtures avoid type assertions and non-null `!` except
  `as const`. Prefer annotations, `satisfies`, builders in `tests/unit/support`,
  runtime guards, real fakes and `defined(value, 'what it is')`.
- The app fake host defines `window.ipc`; drive menu actions with
  `emitPush(page, { type: 'shell-menu-action', id: 'toggle-sidebar' })`. If every
  app E2E spec times out, check `node --check tests/e2e/fixtures/host-init.js`
  first. Screenshot commands are documented in `tests/README.md`.
- Site E2E uses reduced motion, two workers and minimal artifacts by default.
  `TIKTOOLS_E2E_DEBUG=1` restores tracing/artifacts and
  `TIKTOOLS_E2E_WORKERS=n` overrides workers. Prefer one generated test per
  case over loops inside a test. Wait for demo readiness before sending
  showcase frame commands. For changes to code loaded by the built site, run
  the full suite rather than relying only on `--only-changed`, which cannot
  see browser-loaded built code.

## Showcase, tours and duplication

- The intro video records the real demo through `?showcase=1`: in
  remakelive-studio-site, build the site, stage the published demo, then run
  `bun scripts/record-intro.ts` (Playwright Chromium and
  `ffmpeg` required). Do not reintroduce `document.startViewTransition`: it
  crashed headless Chromium inside the scaled docs iframe and is missing from
  older WebKitGTK.
- Guided tours live in `src/web/features/guided-help/tours/` and use the shared
  `@tiktools/plugin-ui/tour` engine through `model/coordinator.ts`. Preserve
  pause/resume, skipped-step accounting and zone-change notes. Demo tours need
  `<TourFrame id="...">` documentation coverage in every locale. Do not add
  extra embeds to `user/live/feed.md` or `user/first-live.md`: landing
  learning-path tests expect exact demo-panel counts there.
- There is no clone detector. When asked to deduplicate, compare similar files
  manually and ignore generated files, locale catalogs, icons and fixtures.
