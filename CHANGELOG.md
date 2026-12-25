# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.3.2] - 2026-12-25

### Fixed

- X: promoted posts and "Who to follow" are hidden again for accounts that get
  X's rebuilt website. The previous version still works too.
- On sites you add yourself, items are measured by their real text length, so
  short items are no longer picked up because of the page's indentation.

## [1.3.1] - 2026-10-18

### Changed

- The store summary no longer lists the supported sites; the Chrome Web Store
  read the list as keyword spam. The listing's description still names them.

## [1.3.0] - 2026-10-18

### Added

- The options page shows Sifter's version and a "Report a site that broke" link.
- LinkedIn posts that mention you stay visible, even when a connection's like or
  comment would otherwise hide them as suggested, so a post you're tagged in opens
  normally from a notification or the feed. Only while "Suggested" is on for
  LinkedIn, Sifter learns your profile link from LinkedIn's left sidebar and
  keeps it only on your device; the setting says so next to the switch, turning
  "Suggested" off deletes it, and Options, "Your exceptions", shows it with a
  Forget button. Sponsored posts still hide.
- Threads is marked experimental, like Facebook: no ad has shown up there yet,
  so its ad path is unconfirmed.

### Changed

- The privacy policy now lists everything Sifter stores, including the LinkedIn
  profile id and why, and states Chrome Web Store Limited Use compliance.
- The store summary names the supported sites; the 128px icon has the store's
  16px padding.

### Fixed

- LinkedIn: going Back to the feed, or Home from Notifications or a company
  page, no longer shows the feed's ads and suggested posts for a moment before
  hiding them. A post you had shown stays shown when you come back to it.
- LinkedIn: opening a post from a notification keeps that post visible, but no
  longer stops Sifter hiding suggested posts in the rest of the feed. Before,
  the whole page went unfiltered, and stayed that way after pressing Home.
- X and other supported sites: a photo whose description is just "Ad" no longer
  hides an ordinary post.
- A failure inside one scan no longer stops Sifter for the rest of the page.
- Settings page: a save that fails says so, and the switches go back to what is
  actually saved. Restoring a backup or pressing Forget can no longer lose a
  change made at the same moment elsewhere.
- Element rules that would match nearly everything on a page (`:root`,
  `[class]`, `:is(body)`) are refused, with a reason.
- Settings page fits a narrow window; a very long muted word or rule wraps.
- Hidden posts stay hidden when a site replaces the page's stylesheets.
- Sites you turned on yourself: posts added as you scroll are found even on long
  pages, without re-reading the whole page each time.

## [1.2.0] - 2026-10-11

### Changed

- The feed no longer jumps or leaves blank gaps when Sifter hides something.
  On LinkedIn and Facebook, a sponsored post that arrives with its label is
  hidden before the browser ever draws it, so its first appearance is already
  the slim Hidden bar and nothing moves. When LinkedIn inserts many posts at
  once, the ones that don't fit that first moment are still checked before the
  next frame is drawn, and any left over are checked as soon as they come near
  the screen instead of after a fixed wait. A post whose label only shows up
  after it is on screen is not collapsed under you: it keeps its place, blurred
  so it can't be read, under a small "Sponsored · Hide · Show" tag. Show unblurs
  it where it is. A tagged post that is off screen below shrinks to its bar
  while you scroll, where you can't see it move. Sifter never scrolls the page
  to make room.
- Fewer style reads mid-scroll. Sifter now checks a label node's raw text before
  reading its computed style, and reads style only for a node whose text could
  carry a marker or a suggested-post phrase at all (a leaf is checked exactly;
  a node with children is checked piecewise across its text nodes, so a decoy
  spliced inside "Promoted" still gets the full read). On a live LinkedIn feed
  most label nodes are names, timestamps and empty buttons, and their style
  reads were the largest share of a decision; the first such read after the
  page mutates also forced a style recalc of everything the page had dirtied.
  Precision and recall are unchanged: the fixture eval and the decoy tests
  still pass.
- In blur mode, a post hidden after it arrived no longer makes the page
  restyle it a second time: Sifter finds the boxes the blur must reach through
  before it changes anything, instead of a frame later.
- README and store listing now say where suggested hiding applies: the home feed
  only, while sponsored hiding runs on every page of a covered site.

### Fixed

- Google: the "Sponsored products" carousel at the top of a shopping search
  ("shoes") was shown. Google now serves it in a third shape, under a renamed
  attribute, with its ad links hidden from view, which Sifter took for "already
  hidden by something else". It is hidden again, and the "Sponsored result"
  heading above a mid-page text ad now goes with the ad.
- LinkedIn: clicking a notification about a post opened the feed with that very
  post hidden as a suggestion. While the feed is showing a post you opened from a
  notification, suggested hiding is off until you leave that page. Sponsored
  posts are still hidden there.
- On a feed that unloads posts far off screen and rebuilds them as you scroll
  back, a hidden ad no longer comes back at full height for a frame and pushes
  the posts you are reading. Sifter remembers how it left each post and puts
  that back before the post is drawn; a post you chose to show comes back shown.
- "Undo" on a post you hid yourself now just undoes your hide. Before, it marked
  the post as "not an ad" for good, so it could never be hidden again even if it
  was one.
- The settings page now names the popup button as it reads ("Hide ads on" and the
  site's name), the hidden-post bar has an accessible name for screen readers, and
  the muted-words box shows the keyboard focus ring.
- On LinkedIn, a tagged or blurred post's text stayed readable while only its
  reactions and comments were blurred. LinkedIn wraps the post body in a box
  the browser doesn't draw itself, so the blur on it did nothing; Sifter now
  blurs what's inside it.
- Chrome's extensions page no longer shows "Cannot create item with duplicate id
  sifter-hide-this" after an update. The right-click menu worked anyway; the
  error is now handled.
- On Facebook, a hidden module in the right-hand column shrinks to its bar at
  once: that column never scrolls off screen, and only it moves, never the feed.
- The scroll bench reported no hides or collapses at all: its probe watched the
  page's root element before the page had one. It now attributes moves to them.
- `pnpm bench:live --suggested` was sticky: it turned the suggested category on
  in the dev profile's storage and never turned it back off, so a later run
  without the flag still hid suggested posts and measured the wrong thing. The
  bench now sets the category explicitly on every on-run. It also reports the
  scanner's own counters (units decided, slices, worst slice) next to the
  trace numbers.

## [1.1.1] - 2026-09-28

### Fixed

- "Suggested" hiding is now feed-only on every site that has it. Pages you
  opened on purpose (a company page or profile you don't follow, a single post,
  search results) are left alone. Sponsored posts are still hidden on every page.
  In-app navigation re-decides the page, so going from the feed to a company
  page brings its posts back without a reload. Adapters declare their feed
  paths with `suggestedPaths`:
  - LinkedIn: the home feed (`/`, `/feed/`), not `/feed/update/...`.
  - Facebook: the home feed (`/`, `/home.php`) and the groups feed
    (`/groups/feed/`); not pages, profiles, single groups, Watch or Reels.
  - Instagram: the home feed (`/`); not profiles, posts, Explore or Reels.
  - X: the "Who to follow" box on `/home` only.

## [1.1.0] - 2026-09-27

### Added

- Facebook: a "Stories bar at the top" suggested rule, hiding the Stories
  module on the home feed (off by default, like every suggested rule).
- A local "rules may be stale" signal, no telemetry: when an adapter's feed
  root exists and clearly holds content but `unitSelector` matches nothing in
  it, the popup shows a quiet line under the site toggle linking to the
  issues page.
- An adapter minimum-signal test (`tests/unit/adapters.test.ts`): every
  adapter needs at least two independent sponsored signals, or a one-line
  allowlist reason, so a weak new adapter or a removed signal fails CI on
  purpose.
- Facebook is tagged **Experimental** in the popup, the settings page and the
  README: it runs and hides what it can, but some "Suggested for you" posts and
  feed ads still get through, and Facebook's markup changes often.
- A real-Chromium selector canary (`tests/e2e/selector-canary.spec.ts`):
  every selector string in every adapter runs through `querySelectorAll` on
  a blank page, because happy-dom silently accepts selectors Chrome rejects.

### Fixed

- Google: no more "Hidden" rows over nothing. Google puts its ad slots
  (`#tads`, `#atvcap`, `#bottomads`) on results pages that have no ads, and
  leaves them empty; each one got a placeholder that Show revealed nothing
  under. Sifter now never hides a unit with no text, image or link, and
  releases one that empties after a hide.
- Lower scroll cost. On a live LinkedIn feed, Sifter's worst task fell from
  11.2 ms to 4.5 ms, and it no longer forces the page to recompute style or
  layout. Scanner slices are 4 ms.
- README and store listing say which parts of each site are covered: Google
  Search results, not Google Hotels, Flights or Maps. The privacy policy says
  the Google host permission covers every page on those domains, as Chrome
  grants it, not only Search.
- The placeholder for a suggested post now names the switch that hid it
  ("Hidden suggestion · People and pages you don't follow") instead of the
  post's first line. A post can match two rules at once (a connection liked it
  and its author is someone you don't follow), so turning one rule off left it
  hidden by the other with nothing on screen saying so; it looked like the off
  switch had failed. Every block option's on and off path is now pinned by a
  matrix test across all sites (`tests/unit/block-options-matrix.test.ts`,
  `tests/e2e/block-options.spec.ts`).
- Threads: hidden sponsored posts flapped on every popup toggle (released on one
  refresh, hidden again on the next). The adapter's label selector counts
  children (`> div:first-child span`), and Sifter's own placeholder had become
  the unit's first child, so a rescan no longer saw the "Sponsored" label. The
  scanner now detaches the placeholder while it reads a hidden unit, so every
  adapter sees the post exactly as the site rendered it. A read that throws
  mid-rescan (the case `decide` already survives) now restores the placeholder
  and the hide before the error propagates; before, that unit came back as a
  visible post with no placeholder and stayed that way.
- `PageState.settled` tells a caller whether the scanner has finished the last
  refresh, so the e2e matrix waits for the real count instead of the 1 s
  snapshot `sifter:refresh` answers with on a slow machine.
- An ad-click link (`googleadservices.com`, `doubleclick.net`, Google's own
  `/aclk`) now marks a unit as sponsored only on Google Search and on opted-in
  generic sites. On a social feed a post that links to one of those hosts in its
  body (a thread about tracking, an adtech job ad) is a real post and stays.
- An element rule that would hide most of a page (`##*`, `##div`, `##body`) is
  now rejected at save time with a reason, and skipped by the scanner if one
  reaches storage another way (an edited backup). The scanner hides the
  innermost match, so `##div` used to blank every leaf of the feed.
- Turning Sifter on for another site now rejects a malformed hostname before it
  is stored, and re-registering the opt-in content script updates the existing
  registration in place. Before, the sync unregistered first and registered
  second, so a refused pattern list left every opted-in site without a script
  until the next successful sync.
- The settings page's Sites table says when Chrome no longer grants access to
  a site you added (revoked in chrome://extensions), instead of showing it "On"
  while Sifter cannot run there.
- Store listing and privacy policy: "hide completely" leaves no note (only
  collapse and blur do), and the Google host permission covers 19 country
  domains, not just google.com.
- A throwing `decide()` (a bad adapter selector, for instance) no longer
  kills the scanner. `scanNow()`'s `running` guard used to mean an
  unhandled exception inside one unit's decision stopped every future scan
  on the page. `decide` and `apply` are now caught per unit: the failure is
  counted (`perf.decideErrors`), warned once per page, the unit is recorded
  as seen so it isn't retried every slice, and the slice's normal
  completion (and later scans) still run.
- `unit.querySelector(adapter.textRootSelector)` (extract.ts) is now guarded
  the same way as the file's other selector lookups: an invalid selector
  falls back to the unit itself instead of throwing.
- LinkedIn hidden posts vanished with their Show row: the virtualised feed
  measures a `display:none` unit at 0px and parks the whole slot off-screen,
  taking a sibling placeholder with it. The placeholder now lives inside the
  unit as its first child, so it moves and resizes with the post instead of
  disappearing. Collapse and blur modes hide the unit's own content through a
  shared stylesheet rather than the unit itself, and the placeholder names
  what it hid (e.g. "Hidden sponsored post · Remedy Entertainment").
- Show is reversible: a shown post keeps its "Showing hidden sponsored post"
  bar with a Hide button, instead of losing the placeholder until reload.
- The content script is now force-injected into launch-site (and granted
  opt-in) tabs that were already open at install or update. Chrome never runs
  `content_scripts` against pre-existing tabs, so Sifter previously did
  nothing on an open tab until the popup was used to toggle the site.
- The content script's initial settings load now retries (300 ms, 900 ms
  backoff) if the service worker is asleep or mid-update, falling back to
  `defaultContext` and logging a warning instead of never starting the
  scanner.
- Facebook's Stories bar left a 160px blank box behind: the block rule hid its
  children, but an inline `min-height` on the unit itself kept the empty slot.
  A collapsed unit now also drops its own min/max/height back to auto.
- A unit already hidden by something other than Sifter (another extension's
  cosmetic filter beating an inline `!important`, invisible to the page CSSOM)
  no longer gets a Sifter placeholder that Show can't reveal: Sifter now skips
  it instead of stacking a hide on top of one.
- A muted word hidden by a `display:none`/`visibility:hidden` decoy no longer
  hides the post: a hit is now confirmed against rendered text before it counts.
- The placeholder for a custom hide now says why: "Hidden by your filter ·
  muted word "layoffs"" or "· rule &lt;selector&gt;", instead of repeating the
  post's own first line.
- The options page now flags a muted word over the 100-character cap at save
  time (it used to say "Saved" and then silently drop it on the next load).
- A muted word under 2 characters is now flagged as too short to match
  anything, instead of being accepted with no effect.

## [1.0.0] - 2026-09-24

### Added

- Seven site adapters: LinkedIn, Reddit, Google Search, X, Instagram, Facebook
  and Threads.
- Three filter categories, each with a global toggle and per-site overrides:
  sponsored posts (on by default), suggested posts from accounts you don't
  follow (off by default, with a per-rule switch for each adapter's kinds of
  suggestion), and custom rules (muted words, element rules in `site##selector`
  form).
- "Show" and "Not an ad" on any hidden post; a right-click context menu entry,
  "Hide this post", for anything missed.
- Opt-in: turn Sifter on for any other site from the popup, using general
  "Sponsored"/"Ad" label detection.
- Settings export/import as a single backup file.

### Known limitations

- Live-verified against a logged-in feed: LinkedIn (sponsored + suggested),
  Instagram (sponsored + suggested), Reddit, X, Facebook (feed and right rail,
  plus suggested), Google Search text ads.
- Google: both known shapes of the top "Sponsored products" carousel are
  covered (verified live, EN and NL). Google serves markup by experiment, so a
  new shape can appear; it is a one-line adapter fix. Promoted places in the
  local pack were never served during inspection, so they are unverified, and
  Google Maps is not covered.
- Threads: runs without hiding organic posts; no ad has appeared live yet to
  confirm the ad path.
- Dutch, German and French marker strings on Facebook, Instagram and LinkedIn
  are baseline guesses, not checked against a live non-English UI. A wrong
  guess misses an ad rather than hiding a real post.
