import type { PageState } from '../src/messages';
import { MARKER_WORDS } from '../src/rules/markers';

// The canary's decisions, apart from the browser plumbing in canary.ts (which runs on
// import), so they can be tested offline.

export type Verdict = 'PASS' | 'INFO' | 'WARN' | 'FAIL';
export type Labels = { total: number; covered: number; onScreenUncovered: number; laterCovered: number; unmounted: number; neverOnScreen: number };
/** Posts hidden as sponsored, and how many of them show nothing that says so. */
export type Hides = { checked: number; unexplained: number };
export type Row = {
  site: string;
  verdict: Verdict;
  why: string;
  path: string;
  units?: number;
  sponsored?: number;
  hiddenNow?: number;
  labels?: Labels;
  hides?: Hides;
  /** Failed in the run named by `retryOf`, did not fail in this one. */
  flaky?: boolean;
  /** The saved structure-only evidence, relative to the repo. */
  skeleton?: string;
  skeletonError?: string;
};

/**
 * What marks an ad whatever our rules say. Deliberately its own short list, not the
 * adapter's selectors: a rule that is too broad would otherwise vouch for its own hides.
 */
export const INDEPENDENT_AD_MARKERS = [
  'shreddit-ad-post',
  '[data-testid="placementTracking"]',
  '[data-text-ad]',
  'a[id^="plap_"]',
  '#tads, #tadsb, #bottomads, #atvcap',
  'a[href*="/aclk?"]',
  'a[href*="googleadservices.com/"]',
  'a[href*="/ads/about"]',
  'a[href*="/ads/ig_redirect"]',
  'a[attributionsrc*="privacy_sandbox"]',
].join(', ');

export type HideCheckArgs = { words: string[]; markers: string };
export const HIDE_CHECK: HideCheckArgs = {
  words: [...MARKER_WORDS, 'sponsored result', 'sponsored results', 'sponsored product', 'sponsored products', 'publicité'],
  markers: INDEPENDENT_AD_MARKERS,
};

/**
 * Runs in the page on every sweep. Every unit hidden as sponsored is looked at until
 * something in it says "ad": a label word standing alone, or an independent marker.
 * What never does is a possible false hide. Counts only.
 *
 * No named functions inside: tsx wraps them in `__name()`, which the page lacks.
 */
export function checkHides({ words, markers }: HideCheckArgs): Hides {
  const w = window as unknown as { __canaryHides?: { explained: WeakSet<Element>; open: Set<Element>; checked: number } };
  const seen = (w.__canaryHides ??= { explained: new WeakSet(), open: new Set(), checked: 0 });
  const known = new Set(words);
  for (const bar of document.querySelectorAll('[data-sifter-placeholder="sponsored"]')) {
    const unit = bar.parentElement;
    if (!unit || seen.explained.has(unit)) continue;
    if (!unit.classList.contains('sifter-hidden') && !unit.classList.contains('sifter-tag')) continue;
    if (!seen.open.has(unit)) {
      seen.open.add(unit);
      seen.checked++;
    }
    let explained = unit.matches(markers) || !!unit.querySelector(markers);
    if (!explained) {
      for (const e of unit.querySelectorAll('*')) {
        const text = e.childElementCount <= 12 ? (e.textContent ?? '') : '';
        for (const raw of [text, e.getAttribute('aria-label') ?? '']) {
          if (raw.length > 0 && raw.length < 64) {
            const key = raw.replace(/\s+/g, ' ').replace(/^[\s·•|:()-]+|[\s·•|:()-]+$/g, '').toLowerCase();
            if (known.has(key)) explained = true;
          }
        }
        if (explained) break;
      }
    }
    if (explained) {
      seen.open.delete(unit);
      seen.explained.add(unit);
    }
  }
  return { checked: seen.checked, unexplained: seen.open.size };
}

export function judge(
  site: string,
  experimental: boolean,
  path: string,
  state: PageState | null,
  lab: Labels,
  isFeed: boolean,
  hides?: Hides,
): Row {
  const base = { site, path, units: state?.units, sponsored: state?.counts.sponsored ?? 0, hiddenNow: state?.hiddenNow, labels: lab, ...(hides ? { hides } : {}) };
  if (!state) return { ...base, verdict: 'FAIL', why: 'the content script did not answer: is the site still in the manifest matches?' };
  if (!state.enabled) return { ...base, verdict: 'WARN', why: 'Sifter is switched off for this site in the dev profile' };
  if (isFeed && (state.units === 0 || state.noUnitsMatched)) {
    return { ...base, verdict: 'FAIL', why: 'no posts matched: the site has likely changed its markup (adapter unitSelector)' };
  }
  if (lab.onScreenUncovered > 0) {
    const why = `${lab.onScreenUncovered} sponsored label(s) reached the screen uncovered`;
    return experimental ? { ...base, verdict: 'WARN', why: `${why} (experimental site)` } : { ...base, verdict: 'FAIL', why };
  }
  // A real post hidden costs more than an ad missed, but a label can also be drawn in a
  // way this check cannot read, so it asks for eyes instead of failing the run.
  if (hides && hides.unexplained > 0) {
    return { ...base, verdict: 'WARN', why: `possible false hide: ${hides.unexplained} of ${hides.checked} hidden post(s) show no ad label or known ad marker` };
  }
  if ((state.counts.sponsored ?? 0) === 0 && lab.total === 0) return { ...base, verdict: 'INFO', why: 'no ad was served this run' };
  // Positive control: Sifter hid ads, so their labels were on the page. Seeing none means
  // the miss check above did not run, and a pass here would be vacuous.
  if (lab.total === 0) return { ...base, verdict: 'WARN', why: 'Sifter hid ads but the label check saw none, so misses went unchecked' };
  return { ...base, verdict: 'PASS', why: `${state.counts.sponsored ?? 0} sponsored hidden, none missed on screen` };
}

/** In a retry of failed sites, what no longer fails is flaky, not healthy: keep that on record. */
export function markFlaky(rows: Row[], retryOf: string): Row[] {
  return retryOf ? rows.map((r) => (r.verdict === 'PASS' || r.verdict === 'INFO' ? { ...r, flaky: true } : r)) : rows;
}
