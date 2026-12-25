# Sifter checkpoint

**Live on the Chrome Web Store, 2026-10-19:** <https://chromewebstore.google.com/detail/sifter/bjmipjakmbcipmioiiboacddkjmbjfck>. The listing page reports version 1.3.1. It is Public (Daniel, 2026-12-25), with about 15 users. The README's Install section now leads with the store link. Entries below that say "not in the store yet" predate this.
- **Releases submit themselves to the store from the next one on (set up 2026-12-25).** All five `CWS_*` secrets exist, and the new token read Sifter's store item. Not proven until a release's `store` job goes green. To renew the credentials: `node scripts/cws-auth.mjs` (`docs/RELEASING.md`). They belong to the Google Cloud project `sifter-publish`.
- **Still open from the roadmap:** Edge Add-ons (Phase 4.8), and Phase 5: Public visibility, launch channels, the adapter-breakage loop.
- **Open PRs (2026-11-15):** only #42 `store/screenshots`. It predates the merges below and conflicts with them in this file, so it needs a rebase; merging it is a visual call for Daniel. #45 `docs/store-description` and #46 `docs/store-live` were merged 2026-11-15.

**Start here (end of session, 2026-12-25).**
1. 1.3.2 carries the X fix. It is released on GitHub and was uploaded to the store by hand; the store API reported it `PENDING_REVIEW` on 2026-12-25. Until it is approved, store users still have 1.3.1, which hides almost nothing on the new X. The next release can't be submitted while that review is pending.
2. After the release, check that the daily canary passes X on the released zip.
3. Phase 2 (canary evidence, then draft-PR adapter repair) is done and switched on; it is the entry just below. **Next is Phase 3: 1.4.0 hardening with muted words on X**, not started (plan: `~/.claude/plans/pure-munching-karp.md`). Read `~/.claude/ops/CHECKPOINT.md` before touching the maintenance layer.
4. `pnpm release` refuses while `scripts/promo-video/` and `docs/store/sifter-promo-1080p60.mp4` are untracked in the main folder. Run it from a clean clone, or commit or ignore them.

**The canary keeps evidence, 2026-12-25 (Phase 2, repo half, merged as #65).** A break now leaves something to write a fix from.
- **Skeleton:** a FAIL saves the page's structure to `fixtures/private/canary/<site>.<time>.html` (gitignored, newest 10 per site). Everyone's text, names, links, ids and numbers are masked before anything reaches the disk; tags, attribute names, class names and known structure words stay (`bench/skeleton.ts`, an allow list). For a missed ad it also keeps up to 3 of the missed posts, since the feed may unmount them.
- **False hides:** each post hidden as sponsored is checked for an ad label or a known ad marker, from a list kept apart from the adapters' own rules. None found gives WARN "possible false hide". It is a prompt to look, not proof. Live on 2026-12-25: 20 hides checked on X, LinkedIn and Reddit, 0 unexplained.
- **Flaky:** `--retry-of <result file>` marks a site that failed and then passed as `flaky`, so an intermittent miss (Reddit) is on record instead of erased by the retry.
- **Harness:** the test tab is brought to the front after loading, and the `options.html is interrupted by another navigation` crash is retried. That crash was never reproduced, so the retry is untested live.
- **Live proof:** v1.3.1 on X fails "no posts matched" and saves a skeleton; the current build passes X, LinkedIn and Reddit.
- **A trap in the masking:** the first version let a handle through (`/PageIndex`, made of structure words), and the fix for that masked X's `-time` ids, which the X rule needs. Both have tests. A new masking rule needs a check in both directions.
- **The repair half is ON since 2026-12-25.** It lives in `~/.claude/ops/maint/`; its state, proof and off switch are in `~/.claude/ops/CHECKPOINT.md`. It acts only when a site matches **no posts at all** on two tested days running, and ends in a draft PR. Missed ads, possible false hides and flaky sites are flagged, not repaired.
- **Reviewing a repair PR:** check that the rule does not depend on an English ad word. In the replay of the X break the worker's rule did, where #62's marker needs no word. Also check reposts and pinned posts live.
- **Not proven:** the push and draft-PR step (the replay stops before it), and a repair on any site but X.
- **Limits:** the canary and the repair run on Daniel's laptop, so nothing is checked while it is off. Threads has given only INFO (inconclusive) in its last six daily runs, so a break there could go unseen; not investigated.

**X rebuilt its web app; Sifter hid nothing there from 25 Nov, 2026-12-25 (`fix/x-new-ui`).** The daily canary flagged it (53 X fails since 15 Nov) and nobody acted. The adapter now matches both versions. Merged as #62.
- **The new marker:** the header link `a[id$="-social"]` on a post with no `-time`: 46 of 46 labelled posts, 0 of 164 others, and no word list, so it should hold in any display language. If the post has a time (an ad quoting a post), the link must read as an exact ad word. A repost uses the same suffix on a `div`. The unit is `li[data-index]`, not the card, because the whole card is a click target.
- **Gate:** verify 562 passed, 6 skipped, eval tp=77 fp=0 fn=0; e2e 50 passed, 1 skipped; permissions unchanged; X canary PASS. No scanner change, so no bench.
- **Live, checked against the posts X's own responses mark as promoted (4 runs on, 4 off):** every promoted post that rendered carried the label, nothing else was hidden. Show on a live ad: 3 of 3 reopened at full height, no gap, still on the feed.
- **With Sifter on, X stops rendering most ads after the first two, and that is X reacting to the collapse.** A stub with no Sifter code that swaps an ad for a 44 px bar does the same (22 of 42 ads never rendered); the bar alone does not (0 of 23), nor did hiding the card with no bar. With Sifter, 32 of 36 never rendered, against 0 of 32 without. **Real posts are not lost:** 7 of 143 never rendered with Sifter on, 9 of 104 with it off (fast scrolling). Rows that appear empty and vanish show up only with Sifter on, never at an index that later held an ad. **So a low ad count on X is not a miss**, and the canary can only ever see a couple of ads there.
- **An ad already on screen at load is blurred in place with a pill, not collapsed** (by design, nothing jumps). A checker that only looks for `.sifter-hidden` misreads it as a miss.
- **Harness trap:** a fresh install opens the options page, which can cover the test tab. The feed then runs at 1 fps and looks like Sifter froze it. Call `page.bringToFront()` after loading. `bench/canary.ts` does this since Phase 2.
- **Unproven:** a non-English display live (the marker needs no word, but only English has been seen), the Following tab, and the old X live (fixture only). X answered with some 429s after about 45 loads in a day, so space live runs out.
- **Reddit's intermittent misses (11 fails) are not diagnosed.** That waits for the Phase 2 evidence capture.
- **Plan and order:** X fix, then canary evidence and draft-PR repair, hardening (1.4.0), modest growth, on-device plain-English filter prototype (1.5.0 only if it passes its gate).

**Next step, X feed filters (Daniel asked 2026-12-25; investigated, nothing built).** Not in 1.3.2: the X ad fix ships first. Evidence is one capture of 210 units on the rebuilt X (46 ads, 164 organic; English, For you tab only).
1. **Muted words on X, target 1.4.0.** Offline, the committed adapter's extraction and the real matcher hit a word in 207 of 207 units with text, and a nonsense control word hit 0. Needs tests on both X fixtures, a live check, and a mention in the UI. Probably no engine change.
2. **Rail switches, after 1.4.0:** Who to follow, trends and news, Premium. Use `blocks[]` with rule ids; Premium (`/i/premium_sign_up`) and trends (`/i/trending/`) have structural links.
3. **Quotes, off by default:** `[data-slot="embedded-tweet-frame"]`, 24 organic units.
4. **Reposts, off by default:** `div[id$="-social"]`, only 2 examples. Collect more first, and check whether that div carries other meanings (pinned).
- **Blocks 3 and 4:** settings store only the rules switched off, so a new rule starts on for anyone with Suggested enabled. They need a default-off flag in the schema, settings and popup first.
- **Not possible:** "recommended / not followed" per post. The markup carries no follow state, and menus, network data and app state are off the table. Auto-switching to the Following tab is not planned: Sifter never clicks for the user.
- **Skipped:** replies (none in the capture), verified (161 of 164 organic units), videos (may mount late, so posts would vanish while being read).
- **Unchecked:** old-X selectors for 2 to 4, the Following tab, a non-English UI.

**The adapter-breakage loop, first half, 2026-11-15 (`ops/scheduled-canary`).** `pnpm canary` now also runs daily without anyone starting it.
- **What runs:** Task Scheduler `SifterCanary`, 13:15, runs `~/.claude/ops/maint/sift-canary.ps1`. It downloads the zip from the latest GitHub release (cached per tag), so it tests what the store serves and not the working tree, and runs `bench/canary.ts --ext <that> --offscreen` on `.dev-profile-edge`. A FAIL gets one retry of the failing sites. It skips itself while the dev-profile window is open.
- **How a break reaches a session:** the maintenance run (07:00, 14:00) reads `bench/results/canary-*.json`, newest row per site. FAIL is a high flag naming the site, a logged-out site is a medium flag, and no completed run for 80 hours is a medium flag. They show at session start for this project. Nothing is sent anywhere.
- **First scheduled-style run, 2026-11-15, v1.3.1:** PASS on LinkedIn, Reddit, X, Instagram, Facebook and all three Google queries; Threads served no ad (INFO).
- **Store watch, same maintenance run, no login:** it asks the store's update endpoint which version it serves, reads rating, rating count and users off the listing page, and reads GitHub for the newest release and for issues opened by other people. Flags: the store not serving the extension (critical), a release the store still doesn't serve after 4 days (medium: not submitted, stuck or rejected), a rating change (shown 5 days; medium when it fell), an open issue from a user (medium). Baseline on 2026-11-15: 1.3.1 served, 5.0 from 4 ratings, 11 users. Config is `project_probes.sifter.store` in `~/.claude/ops/maint/policy.json`.
- **Superseded in part 2026-12-25:** see "The canary keeps evidence" above for the false-hide check and the repair half.
- **Still Daniel's:** keeping the dev profile logged in. A site that logs out stops being tested, and the flag says which.

**Audit pass, 2026-11-15 (`perf/audit-2026-11`).**
- **Fixed:** the generic extractor measured a unit's text with `/s+/g`, not `/\s+/g`. It collapsed runs of the letter "s" and left whitespace in, so an indented short item could pass the 80-character floor and text heavy in "s" could miss it. Two tests in `tests/unit/adapters.test.ts` fail on the old pattern.
- **Trimmed:** `findGenericUnits` and `findGenericUnitsIn` no longer copy every element of the page to keep 6000; `isOwnMutation` no longer builds an array per mutation record.
- **Found, not changed (needs a design call, it touches the re-enable path):** a site that is switched off or paused still builds the `Scanner`, attaches the subtree `MutationObserver` and the viewport scroll and gesture listeners (`entrypoints/content.ts:100-116`, `scanner.ts` `start()`). `scanNow` returns early, so the cost is the observer callback and listeners only. Not measured.
- **Found, not changed:** `offParamPresent()` builds a `URLSearchParams` per mutation batch while the URL has a query; `laneRun` calls `Object.keys(overrides)` per lane run. Both small; bench before touching the lane.
- **Dependencies:** `pnpm audit --prod` is clean. Minors are available (wxt, zod, vitest, Playwright, marked, web-ext); the majors (preact 11, happy-dom 21, @babel/core 8) are a separate decision. `softprops/action-gh-release@v2` in `release.yml` is the one action not pinned to a SHA.
- **Untracked on Daniel's machine, deliberately not committed:** `docs/store/sifter-promo-1080p60.mp4` (6.2 MB) and `scripts/promo-video/` (`render.py` is Python, which this repo does not use; `scripts/readme-gif.mjs` is the Node pattern to port it to).

**Landed 2026-10-17:** #36, #37, #35 and #38 are merged into `main` in that order. Statuses below that say "open" or "not merged" predate that.

**Open at the end of 2026-10-17: PR #39 `bench/style-attribution`.** It is bench and docs only, CI verify green. Not merged: Daniel hasn't asked. The evidence is in "Follow-up on the open audit items" below. None of the four decisions has been answered. Each has my recommendation:

1. **Rule-7 wording.** Give the debounced pass the lane's "one longest unit read" exemption, and stop billing GC, incremental marking included, against the 8 ms.
   - **Recommendation:** yes, but only together with a new bench counter for Sifter's own allocation. Sifter adds to GC pressure, and its share is unmeasured.
   - **Caveat:** the exempted recalc isn't always moved work. Sometimes the page's next recalc still costs 14–34 ms.
   - **Scope:** the change touches BRIEF.md §3 and the CLAUDE.md rule text.
2. **Collapse consumes the feed about 2.8× faster.** LinkedIn renders more per second, but jank per post loaded is level.
   - **Recommendation:** accept it. Before closing, rerun 2–3 ads-only off/on pairs: ads-only 2 (0.45 → 1.23) isn't explained by the collapse geometry.
   - **The alternative:** taller bars, or blur when many posts are hidden.
3. **First-visit flash.** On a full load, 2–3 units show for 3–7 frames in 6 of 7 launches. `document_start` = no for v1 was Daniel's session-5 call.
   - **Correction, 2026-10-18:** the content script already runs at `document_start` (`entrypoints/content.ts:66`). The 2026-10-17 note blamed injection at idle; that was wrong. The scanner starts only after the `getContext` round-trip to the service worker and `<body>`. In a fresh launch the worker is cold, so the likeliest cause is that round-trip losing the race with LinkedIn's first paint. This is unmeasured.
   - **Recommendation:** keep it, unless he notices the flash in real use.
   - **If not:** first time the `getContext` round-trip on a cold launch against the first unit insert, and only then decide on a fix.
   - **Ruled out:** selector-only CSS at load, because it conflicts with rule 6.
4. **Manual checks, Daniel's:**
   - A true background tab: Playwright always reports the page as visible.
   - Reload Sifter in `chrome://extensions` with LinkedIn open, to test the orphan handoff and the latch.
   - Dutch UI and dark mode. **Update 2026-10-18:** the extension has no i18n (no `_locales`); its UI is English only. "Dutch UI" can only mean LinkedIn's own language. Dark mode of the popup and options was rendered: clean.

**Store-readiness audit (2026-10-18, `main` at `1102acc`, v1.2.0; `main` is 19 commits ahead of the tag).** The verdict was **not ready to submit yet**. The code and tests were healthy, but three privacy and listing blockers remained, all of them text. Sifter isn't in the store yet, and no `CWS_*` secrets exist.

**Status: every finding below is fixed on `fix/store-readiness`** (stacked on #39, pushed, not merged), except the trader declaration and the dashboard steps, which are Daniel's. Contact email: Daniel chose his personal address over the work one (2026-10-18); PRIVACY.md carries it.
- **What landed:**
  - One commit per code item, from `3b71c9f` (the aria gate) to `f276b01` (the profile-id consent).
  - `9528953` covers the docs, manifest and icon.
- **Gate:**
  - verify: 544 passed, 5 skipped; eval tp=72 fp=0 fn=0.
  - check:permissions: unchanged.
  - e2e: 49 passed, 1 skipped. The previous run failed `stability.spec.ts` "a tag in a pinned rail" once; it passed twice alone, so it may be flaky.
  - bench:scroll at cpu 1 and cpu 4, in Edge, plugged in: both OK.
  - zip: 116 kB.
- **New since the audit (CWS policy in force 2026-08-01):**
  - Collected data must be strictly necessary, and must be prominently disclosed in the UI before collection. Data stored only on the device counts.
  - The profile id is now learned only while Suggested is on for LinkedIn, and deleted when Suggested or the site goes off (`pruneSelf` runs on save, load and import).
  - The switch carries a disclosure line, in the options page and the popup.
  - PRIVACY.md now says "sends nothing anywhere" instead of "collects nothing". The privacy-tab answers are in `docs/STORE_LISTING.md`.
- **A broken bundle was caught during the work:**
  - The `tooBroad` commit put a raw U+FFFF in a regex. Chrome then refused to load the extension ("isn't UTF-8 encoded").
  - It is fixed in `13b2a67`, and `tests/unit/source-encoding.test.ts` guards the source. Only e2e covers the built bundle.
- **Residual:**
  - Generic opt-in pages over 6000 elements: the first card set isn't recognised until the first append.
  - A unit that later gains inner units keeps both as candidates.
  - The content-script path that starts self-learning when Suggested is turned on mid-page has no unit or e2e test.
  - The category name "Social Networking" is unverified. The store page sits behind a consent wall, so check it in the dashboard dropdown.
- **Next:**
  1. Merge #39 and this PR (Daniel).
  2. `pnpm release minor`, then merge the release PR. That is the release.
  3. Submit the v1.3.0 zip as Unlisted, by hand, per `docs/ROADMAP.md` Phase 4.

- **Receipts, all green:**
  - `pnpm install --frozen-lockfile`: OK.
  - `pnpm verify`: 513 passed, 5 skipped; eval tp=72 fp=0 fn=0.
  - `pnpm build`: zip 106.7 kB, 15 files, no source maps or dev files.
  - `check:permissions`: unchanged, 4 permissions and 27 hosts.
  - `test:e2e`: 49 passed, 1 skipped.
  - `pnpm audit --prod`: 0 vulnerabilities.
  - `pnpm canary`, live: PASS on linkedin, reddit, x, instagram, facebook and three Google queries, none missed on screen. Threads INFO: no ad was served.
  - **Caveat:** the canary checks for misses, not false hides.
- **Blockers, all text:**
  1. **`PRIVACY.md` doesn't disclose the LinkedIn profile id that `main` stores** (`src/storage/settings.ts:37`, from #35). It is also in backups. The live Pages copy has the same gap. Add a bullet and bump "Last updated" before the next release. That release auto-submits once the secrets exist.
  2. **No Limited Use statement.** Add the sentence "complies with the Chrome Web Store User Data Policy, including the Limited Use requirements" to `PRIVACY.md`.
  3. **Privacy-tab data answers contradict each other.** `STORE_LISTING.md:52` says "collects no user data", but `ROADMAP.md:95` says "website content". Google's FAQ requires disclosure even of data handled only on the device. Declare "Website content" (local only, never sent). If 1.3.0 is the build submitted, also declare "Personally identifiable information" (local only), for the profile id.
- **Should fix before submitting:**
  - **Precision: the generic `aria-label` marker runs on every adapter** (`src/extract.ts:553-556`). Any `aria-label` that is exactly a marker word ("Ad", "Sponsored" and so on) hides the unit. The hit carries no `node`, so the foreign-hidden check never runs.
    - **Plausible case:** X turns an image's alt text into `aria-label`, so a photo with alt "Ad" hides the tweet. This mapping isn't verified on a capture.
    - **Nothing depends on this path:** no public fixture has a marker word in an `aria-label`, and the only test of it uses `adapter = null`.
    - **Fix:** gate it to `!adapter`, like ad-click links. Pass `el` as `node`. Add a negative X fixture.
  - **Manifest `description`** (`wxt.config.ts:18`): the dashboard shows it as the summary, and it names no sites. Use the drafted line in `STORE_LISTING.md:11`.
  - **Category:** "Productivity" and "Social & Communication" are deprecated. Use "Social Media & Networking".
  - **`scripting` justification:** add that it also registers opt-in sites and injects into already-open tabs after install.
  - **Single-purpose statement:** add that it covers suggested posts and filters too.
  - **Threads:** the listing calls it experimental, but the popup shows no badge (`src/sites.ts:108`). Make the two agree.
  - **`ROADMAP.md` Phase 4 is missing items:**
    - the trader/non-trader declaration (EU DSA);
    - a verified contact email;
    - language;
    - support URL (suggested: the GitHub issues page);
    - a host-permissions line.
    - It also names a stale zip version.
- **Low:**
  - **Options page layout:** a 300-character muted word overflows the page sideways (`.errors li` needs `overflow-wrap:anywhere`). At 400 px the Sites table clips its last column.
  - **`runSlice` has no try/finally:** one throw would leave `running` stuck and stop scanning for the page's life. No throwing path was found.
  - **Options page errors:** `void bg(...)` calls are uncaught, so a failed save shows no error.
  - **Lost settings writes:** a write from the options page can race one from the service worker (`importBackup`, Forget).
  - **Generic opt-in sites:** they scan only the first 6000 elements, and do a full-document walk each pass.
  - **`tooBroad`:** misses `:root` and `[class]`.
  - **Zod's bundle:** it contains a `Function('')` probe (blocked by CSP, but scanners flag it). Zod's `jitless` silences it.
  - **Icon:** the artwork fills 120 of 128 px; the guideline is 96 px.
  - **Contact email:** `PRIVACY.md:43` publishes the work email. That's Daniel's call.
- **Refuted:** "storage.local `setAccessLevel` is a no-op". Tested on the build in Chromium 153: `setAccessLevel` on `local` returns ok, and a content-script `chrome.storage.local.get` is denied ("Access to storage is not allowed from this context"). Versions near the manifest's minimum (116) are untested.
- **Which zip:** fix the blockers first, run `pnpm release minor`, and submit the v1.3.0 zip from its GitHub Release, by hand (`docs/RELEASING.md:68`). The first reviewed build should already carry the profile-id disclosure.
- **Daniel's, in the dashboard:** developer account and fee, trader declaration, contact email, then submit as Unlisted.

**Older history** (everything up to the LinkedIn in-app navigation work of 2026-10-17, plus the session notes, gate tables and live verification tables) is in [`docs/CHECKPOINT-archive.md`](docs/CHECKPOINT-archive.md). A "below" that leads nowhere here leads there.

## Deviations from BRIEF.md (deliberate)

- **Adapter schema:**
  - `hosts[]` rather than `host`, because Google spans 19 country domains
  - adds `adSelectors`, `labelNodeLimit`, `adContainerSelector`, `blocks`, `suggested`, and a `verified` provenance note
- **Manifest:** adds `activeTab` and `contextMenus`. Google domains are enumerated, because match patterns can't wildcard a TLD.
- **Storage:** set to `TRUSTED_CONTEXTS`, and the background authorises each message by sender.
- **Overrides:** "Show" sticks per element for the page session. "Not an ad" persists per fingerprint.
- **Categories and filters:** the categories, muted words and element rules (`site##selector`) are an ad-blocker-style layer on top of the brief.

## Do not undo

- **Releases come from `main`, never from a hand-pushed tag** (2026-10-11): `release.yml` tags a version that has no tag yet, and the store job is separate so a refused submission can be re-run alone. `permissions.lock.json` changes only on purpose: a new required permission disables Sifter for existing users.
- **The pre-paint lane looks only at units born in the batch** (session 18, `bornUnits`): an added root or a unit inside one. A unit reached by `closest()` from a changed node was already painted, and hiding it there is the old jump. It reads no layout, honours overrides, off rules, `covers` and `suggestedPaths`, and every hit is confirmed by `decide()`. `tests/unit/prepaint.test.ts` (with a parity run over every public fixture).
- **The lane's first record and first unit always fit the 1 ms cap** (session 18): the cap is asked before every further one. Asking first let one slow clock read skip whole batches (51 bare frames in the e2e oracle). Since 2026-10-07 the cap also leaves the batch's single longest read unbilled (`laneClock`): that read pays the page's own style recalc, and billing it cut the cheap reads after it into blurred tags.
- **A hide from a user-started pass applies at once, an existing tag stays a tag** (session 18, `changesHeight` in `scanner.ts`): the reader asked for the change, and `keepInPlace` holds the screen.
- **A below report never collapses a unit by itself:** every one waits for a fresh rect read in a frame. Mid-scroll (session 18b, P1) a tag collapses only when that rect puts it at `top ≥ innerHeight + max(120, speed × 100 ms)`; the speed lead covers the compositor running ahead of the main thread. A long site task holds scroll events back, so "not scrolling" can be false while the compositor scrolls (881 px, 2026-10-01; `belowCameNear` counts the jumps this prevents). Never collapse on or above the screen.
- **The lane gets one `requestAnimationFrame` continuation, never a chain** (session 18b, P3): the rAF runs before that frame paints, so what the 1 ms cap cut is still hidden before it is drawn. What that cuts is queued and watched, and `approach()` ends its debounce once one is within a screen (P2). The debounce is a token, so a superseded timer is a no-op.
- **One slice chain, prompt only when the reader may see the result:** `nextSlice(prompt)` in `scanner.ts`. Two chains would double the per-frame cost. A 50 ms timeout for everything would bill idle-less slices to LinkedIn's scroll.

- **Pinned means a fixed or sticky side column, at the first look:** never "it stayed put through a scroll" (a correction scroll leaves every feed card put), never "its box fits the window" (a full-width fixed feed box fits). `sideColumnOf()` in `viewport.ts`.
- **The tracker flush waits two frames after `scrollend`:** one frame paints the collapse with the scroll, as a layout shift.
- **The tracker pinned-box style walk** is a `getComputedStyle` outside `decide()`: idle flush only, once per tag at its first look on screen, never mid-scroll. (The lane's label reads are the other, under amended rule 7.)
- **`renderedWithin` in `src/extract.ts`:** innerText returns the full text of an element that is itself `display:none`.
- **`renderedText`, not innerText, for labels:** innerText forces whole-page layout mid-scroll.
- **`hasContent` guard at the top of `decide()`:** a unit with no text, media or link is never hidden, whatever marks it, and is released if it empties after a hide. Google serves `#tads`/`#atvcap`/`#bottomads` empty on no-ads pages; without the guard each one got a "Hidden" row over nothing (live report, 2026-09-27). It keeps no `seen` record, so an image-only fill is still decided. `tests/unit/empty-shell.test.ts` + the e2e case in `google-late.spec.ts`.
- **`isAdClickUrl`:** matches `/aclk` only as a whole path segment on google.* hosts.
- **The Google `unitSelector`:** avoids complex `:not()`, which happy-dom ignores.
- **Scanner slicing:**
  - the scanner decides from MutationRecord dirt and runs in idle slices, reads before writes
  - no `innerText` or `getComputedStyle` outside `decide()`
  - run `pnpm bench:scroll` after any scanner change
- **`closed()` in `src/rules/filters.ts`:** Chrome auto-closes an unfinished selector on its own, but inside the joined block selector it swallows its neighbours.
- **Suggested rule ids** (`suggested.rules[].id`) are storage keys: renaming one silently resets every user's switch for it.
- **Background `authorize()`:** a content script's hostname comes from `sender.url`, never from the message.
- **Placeholder CSS through one adopted sheet** (`placeholderSheet` in `src/content/hider.ts`): a `<style>` per placeholder re-parses the same CSS on every hide. Keep the `<style>` fallback for realms without constructable sheets.
- **`rel=sponsored` is global; ad-click URLs count only on Google and on opted-in generic sites** (`adLinks` gate in `detectMarker`, session 10). Decided 2026-09-25; the reasoning sits above the check in `src/extract.ts`.
- **`tooBroad()` runs twice**, at save (`parseRules`) and in `compileContext`: storage is data, and an imported backup skips the options page.
- **`doSync` updates the opt-in registration in place** (`updateContentScripts`), and unregisters only when the match list is empty. Unregister-then-register left every opt-in site dark when the register step was refused.
- **The placeholder is the unit's first child, not a sibling** (session 6): LinkedIn's virtualised feed parks a 0-height slot off-screen with its siblings. Collapse and blur go through `UNIT_CSS` on the unit's children; only `hide` mode writes inline style to the unit.
- **`content.ts` registers the probe listener before its first `await`:** install-time `executeScript` and `content_scripts` can start in the same tick, and a late listener lets both instances run.
- **Foreign-hidden check is gated on `hider.isHidden(unit)` first** (session 7): a rescan reads a hidden unit with Sifter's own hiding in place, and without the gate it would call its own hide foreign and release it.
- **No unmask in `decide()`** (session 11): a rescan of a collapsed unit reads it with the classes on, and `collapsedByUs` discounts exactly the collapse's `display:none` on the unit's direct children. Lifting the classes cost a style recalc plus a forced layout of the post, twice, 9-10 ms per rescan on live LinkedIn. The placeholder is detached for the reads only when `positionalSelectors(adapter)` (Threads today). `tests/unit/rescan-no-unmask.test.ts`.
- **`renderedWithin`'s `checkVisibility` fast path trusts only a yes, and only when the unit carries no Sifter class** (session 11). It looks past the unit, so a no falls through to the exact walk. Pass both option spellings: Chrome 116-120 know only `checkOpacity`/`checkVisibilityCSS`.
- **`changeSignature` must equal hashing `stableText`** (session 11): it is a one-pass rewrite, pinned by `tests/unit/change-signature.test.ts` (5000 seeded random strings plus hand cases).
- **Slice budget is 4 ms, not 8** (session 11): `HARD_RULE_MS` stays 8 for the over-budget counter. `DECIDE_COST_PRIOR_MS` (1) keeps the first slice after load from running cold code to an overrun.
- **`decide()` and `apply()` run through `decideSafely`/`applySafely`**: a throw inside one unit must not leave `running` true with no scan scheduled.
- **A hide decided after paint is a blurred tag, not a collapse and not a veil** (session 18, blur 18b): the post keeps its place, blurred and unclickable, under a zero-height "Sponsored · Hide · Show" bar, and counts as hidden. A tag that only stayed readable leaked most ads ("removes 80% of the value", Daniel). Show unblurs in place. The veil (sessions 15-17) left the blank gaps Daniel reported; every collapse above or on screen moved the feed, however it was timed. Never bring back an automatic collapse on or above the screen, or a `scrollBy` to hide one. `tests/unit/hider-tag.test.ts`, `tests/e2e/stability.spec.ts`.
- **Zones must allow for the scroller's clipping** (session 15, `zoneOf` in `src/content/viewport.ts`): not intersecting is not outside the window. A feed that scrolls inside an element clips cards behind its header while their boxes still reach into the window; place them by the window's middle. `tests/unit/viewport-zone.test.ts` and the clipped-element e2e variant.
- **A rule's `covers`** (session 17): an off rule that matches a unit silences the rules its signal brings along (LinkedIn `activity` covers `follow`). Without it, switching "network liked" off just re-hides the post as "don't follow".
- **Load grace before tags** (session 17, `LOAD_GRACE_MS`): until the first gesture or scroll, a hide collapses at once. Nothing anchors the reader yet (Google `#tads`, `google-late.spec.ts`).
- **Anchored releases** (session 17, `Scanner.anchored`): pause, Show all and a switch turned off correct the scroll on the first visible unit that is not changing. Unanchored, every hidden post above the screen expands under the reader.
- **Popup broadcast debounce 500 ms** (session 17): rapid toggling becomes one re-decide.
- **Muted words autosave** (session 17): a typed word lost on navigation read as "muted words don't work".
- **Tracing is gated** (session 17, `src/content/trace.ts`): only dev and `SIFTER_TRACE=1` builds record latency and flips. A release build must not contain it (grep `enteredWhileQueued` in the built `content.js`: 0).
- **Near-first decide queue** (session 17, `src/content/near.ts`): units within a screen of the viewport are decided first. Most mid-scroll in-view hides had entered the screen while queued.
- **The Facebook `stories` selector needs the `role=region`:** a bare `/stories/` link matches every post whose author has a story (19 of 19 posts in the capture).
- **A tag's `display: contents` boxes are read in the decide phase, before any write**
  (Phase 2, e296c6f): reading them after the tag's class and placeholder writes forced a
  12-25 ms style recalc per late tag on live LinkedIn.
- **A label candidate needs the wanted word at a word boundary** (Phase 2, 591af3b,
  `piecesMayHit`): letters and digits only count as joining, matching `labelKey`. The
  check must stay a superset of rendered hits, because an unconfirmed label keeps its raw
  text. Seeded property test in `tests/unit/extract.test.ts`.
- **One decide-cost sample counts for at most a slice** (Phase 2, 8caad31): a GC inside one
  decision otherwise starves the next slices to one unit each.
  `tests/unit/slice-estimate.test.ts`.
- **`release.yml` matches the CHANGELOG heading with `index()`, not a regex.** `## [x.y.z]` as an awk regex is a character class and never matches; this failed the first `v1.0.0` run after every test had passed.
