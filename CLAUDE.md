# Sifter

Chrome MV3 extension that hides native sponsored units ad blockers miss, plus
plain-English filters. The spec is `BRIEF.md`; current state and next steps are in
`CHECKPOINT.md`. Work one milestone (BRIEF.md §9) per session, and do not start the
next until the current one's acceptance criteria pass.

## Commands

Use `pnpm` (installed globally). On this Windows machine, run from Git Bash or PowerShell.

| Command | What it does |
|---|---|
| `pnpm install` | install deps (runs `wxt prepare`) |
| `pnpm dev` | opens Chrome with the extension loaded, hot reload |
| `pnpm build` | production build to `.output/chrome-mv3` and a zip in `.output/` |
| `pnpm typecheck` | `tsc --noEmit`, strict |
| `pnpm test` | Vitest unit tests (happy-dom), includes the fixture judge |
| `pnpm eval:mock` | runs the pipeline over `fixtures/public`, prints precision/recall, fails on any false hide or missed ad; writes `evals/results/` |
| `pnpm test:e2e` | builds, then Playwright against the built extension with fixtures served at the real site URLs; all other network is aborted |
| `pnpm bench:scroll` | builds, then scrolls a synthetic feed with the extension off vs on (4x CPU throttle); frame, layout and scanner counters (incl. `worstSlice`, the longest slice's phase breakdown), and a verdict line per run. Args: `--site linkedin\|facebook --start --seconds --runs --cpu --strict --browser <exe>` (`--browser` runs a native browser instead of the emulated Chromium; on this laptop pass Edge for real ms; `--strict` exits 1 when the on-run breaks the budget; `facebook` adds a rail with a sponsored module so the anchored block rules are on the path). The 4x run is the frame A/B; **`--cpu 1` is the hard-rule-7 check** (slice budget in real ms), run both after a scanner change. `--virtual [--pattern all\|down\|up\|reverse]` scrolls `fixtures/public/linkedin-virtual.html` (inner scroller, unmount/re-create) with the probe driving, and reports visible jumps per frame; any jump with Sifter on fails the verdict |
| `pnpm bench:live` | local only: scrolls the real logged-in feed in native Edge (`.dev-profile-edge`) and traces what Sifter costs it, from the trace's `chrome-extension://` calls (LoAF and the CDP Profiler can't see content scripts). Reports ms/s, the per-task max and p99, and forced style/layout inside Sifter with stacks. Args: `--site --seconds --mode on\|off\|both --suggested --profile --invalidations --pattern down\|up\|reverse\|fling\|read --probe` (`--invalidations`: counts what scheduled each style invalidation and how many came from Sifter; every result also carries a count-only `dom` snapshot and `ext.callMaxNetOfGc`, the longest call net of GC, incremental marking included, and `ext.worstCall`, that call's self time by trace event plus its recalcs; `--profile` adds `worstCallProfile`, samples inside that call only) (`--probe`: per-frame scroll-stability probe, `bench/probe.ts`; it reads layout every frame, so don't time frames from a probe run; a run that scrolled 0 px exits 1) (per-function self time; build with `SIFTER_NOMINIFY=1` for readable names). Run `pnpm build` first, and afterwards if you used `SIFTER_NOMINIFY`. Raw traces go to TEMP and hold private page content: never commit them. Both benches also report `stability` (visible layout-shift moves, blamed by time on `hide:`/`collapse:<zone>` or `site`; compare against the off-run, LinkedIn moves 250 px on its own) and the scanner's `late` counters (pre-paint lane hits, abstains, over-budget batches and releases; late catches tagged in view or collapsed far below) |
| `pnpm store:assets` | builds, then renders the store screenshots and promo tile into `docs/store/` from the fixtures |
| `pnpm readme:gif` | builds, then renders `docs/readme.gif` (before / with Sifter / Show) from the LinkedIn fixture; needs `ffmpeg` on PATH |
| `pnpm verify` | typecheck + test + eval:mock (what CI runs) |
| `pnpm canary` | local only: loads the build into native Edge on `.dev-profile-edge` (close that window first) and visits every launch site plus three Google queries. Per site PASS / INFO (no ad served) / WARN (logged out, `/sorry`, a miss on an experimental site, or a possible false hide: a post hidden as sponsored with no ad label or known ad marker) / FAIL (no units matched, or a sponsored label reached the screen uncovered); exit 1 on FAIL. `--sites a,b --seconds --ext <dir> --offscreen --retry-of <result file>` (`--retry-of` marks a site that failed there and passes now as `flaky`). Results are counts and paths only, to `bench/results/`. A FAIL also saves a structure-only skeleton of the page to `fixtures/private/canary/`, with all text, names, links and ids masked (`bench/skeleton.ts`): write the fix from that, and never commit it. **It also runs daily, unattended** (Task Scheduler `SifterCanary`, 13:15) against the latest *released* zip with the window off the desktop; it skips itself while the dev-profile window is open. A FAIL, a logged-out site or three days without a run arrives as a maintenance flag at session start. Runner and probe live outside this repo, in `~/.claude/ops/maint/` (`sift-canary.ps1`, `probeCanary`) |
| `pnpm check:permissions` | after a build: fails when the manifest's permissions, hosts or content-script matches differ from `permissions.lock.json` (CI runs it). `--update` rewrites the lock |
| `pnpm release patch\|minor\|major` | opens the release PR (bumps the version, dates `[Unreleased]`). Merging it is the release; see `docs/RELEASING.md`. `--dry` changes nothing |

**Releasing:** `docs/RELEASING.md`. Never push `v*` tags by hand: `release.yml` runs on every push to `main` and releases when `package.json`'s version has no tag, then submits to the Chrome Web Store when the `CWS_*` secrets exist.

First e2e run on a new machine: `pnpm exec playwright install chromium`.

`pnpm dev` needs `web-ext` (a devDependency; without it WXT silently prints "load manually"). Branded Chrome 137+ ignores `--load-extension`, so a gitignored `web-ext.config.ts` points `binaries.chrome` at a browser that still honours it, with a persistent `.dev-profile*/` folder (create it first). Copy that pattern on a new machine. **On this ARM64 laptop use Edge (native), not Playwright's Chromium**: that build is x64 and runs emulated, and the whole page janks with Sifter off. Judge scroll smoothness only in a native browser, and only by A/B with the site toggled off.

## Hard rules (BRIEF.md §3, verbatim)

1. No backend, no servers, no analytics, no remote config. Everything runs in the browser.
2. No remote code. Model output is data: verdict JSON or CSS selector strings. Never `eval` it, never inject it as HTML or script, never assign it to `innerHTML`. Selectors are only passed to `querySelectorAll` inside try/catch and to generated CSS after validation (§5, tier 2).
3. Send the model candidate unit text only, capped per unit. Never full page HTML, form field values, cookies, or URLs with query strings.
4. API keys live in `chrome.storage.local` and are read only in the service worker. Content scripts, popup and options never receive a stored key back after saving it. Never log keys.
5. Never remove nodes from the page. Hide by adding a class and inline style to the unit root, so infinite scroll and site JS keep working. Every hide is reversible in one click.
6. Precision over recall. Hiding a real post costs more trust than missing an ad. When the model is unsure, don't hide.
7. Content script main-thread work stays under about 8 ms per mutation batch (measure with `performance.now()` in dev builds). Debounce mutation handling by 250 ms, except the pre-paint lane: in the MutationObserver callback, before the browser paints, it looks only at units added whole in that batch, reads attributes and `textContent`, reads style only on a candidate label node (`checkVisibility`, plus a computed-style walk for a split or hidden word), and never reads layout. It is capped at 1 ms per batch, not counting its one longest unit read (on a live feed that read pays the page's own pending style recalc, early), and the first unit always fits. What the cap cuts gets one same-frame `requestAnimationFrame` continuation, before that frame paints, capped at 1 ms the same way and never chained; the rest is queued for the debounced pass, which confirms or releases every lane hide. A queued unit that comes within a screen of the viewport ends its debounce early. Only send units to the model that are in or near the viewport.
8. All provider calls go through one interface and respect the daily budget.
9. TypeScript strict. No `any` in `src/` outside typed boundary shims.
10. `pnpm test` and `pnpm eval:mock` pass before a milestone is called done.
11. Design for service worker termination: no state that only lives in memory. Persist cache, budget counters and settings to storage.

## Conventions learned while building

- **Tests never touch live sites.** Fixtures in `fixtures/public/` are synthetic and
  carry `data-gold="sponsored|none"` on each unit root and `<meta name="sifter-host">`.
  Real captures go in `fixtures/private/` (gitignored) and never get committed.
- **Adapters are JSON** (`src/adapters/*.json`, validated by `schema.ts`). A broken
  site should be a one-line selector fix. Record how and when selectors were checked
  in the `verified` field.
- **Storage is locked to trusted contexts** (`setAccessLevel` in the service worker).
  Content scripts get settings and overrides only by message (`src/messages.ts`).
- **innerText is not a visibility check.** For an element that is itself
  `display:none`, it returns the full text. Label nodes go through `renderedWithin`.
- **Never read innerText in the content script.** On a live feed mid-scroll it
  forces a synchronous layout of the whole page (13 ms for one unit on LinkedIn).
  `renderedText` walks computed style instead (a style pass, no layout), and
  leaves skip even that. LoAF does not attribute isolated-world scripts, so an
  A/B toggle is the only honest measure of what Sifter costs a real page.
- **Keep selectors simple.** happy-dom ignores complex `:not(a b)`, so a selector
  that works in Chrome can silently mis-judge in the evals. The scanner keeps
  innermost units only, so prefer that over exclusion selectors.
- **Fingerprints use the site key**, not the hostname, so aliases (twitter.com,
  google.nl, threads.net) share overrides. Opt-in hosts are the opposite: the real
  hostname, because they become match patterns.
- **The fixture gold includes suggested units.** The eval turns suggested on, so a
  `data-gold="suggested"` unit is a true positive, not noise.
- **CI runs more than `pnpm verify`**: build and e2e too. A green verify is not a
  green CI.
- **Give scanner tests a positive control.** A regression test whose units don't
  match the adapter's `unitSelector` passes without testing anything. Assert that
  the thing was hidden or queued first.
- **Writing code with backslashes:** use the Write/Edit tools. Bash heredocs and
  `node -e` strings mangle `\.`, `\n` and `\u0000` (this corrupted a regex and put
  a NUL byte into a .tsx file in session 3).
- Python is not used here. Node 24, pnpm 12.
- **A bench pass can be vacuous.** On battery saver this laptop renders at 30 fps (frame
  p50 33 ms with Sifter off), which makes frame A/Bs noise and stops `bench:scroll`
  reaching its append threshold. Then `cards` equals `--start` and no new code path runs.
  Bench plugged in, and check `cards` > `--start` and the lane counters are non-zero
  before reading a pass.
- **Two shapes for per-adapter evidence, not three.** For a whole page module
  (a rail, a carousel), use `blocks[]` with an `anchor`: the scanner finds the
  anchor cheaply in a dirty subtree and climbs to the module, instead of
  evaluating the module's own selector document-wide. For per-unit signals (a
  label word, a structural marker), use `suggested.rules[]` (or the top-level
  `adSelectors`/`labelSelectors`/`words` fields for the sponsored case) rather
  than inventing a third mechanism. A new adapter should never need its own
  bespoke detection path.
- **A rule's `covers` names the rules its signal brings with it.** While the
  covering rule is switched off and matches a unit, the covered rules don't fire on
  it. LinkedIn: `activity` covers `follow`, because a liked stranger's post carries
  a Follow button too. Without it, a switch reads as broken: the post just hides
  under another rule.
