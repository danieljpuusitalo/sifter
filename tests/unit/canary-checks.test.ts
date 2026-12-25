import { beforeEach, describe, expect, it } from 'vitest';
import { checkHides, HIDE_CHECK, judge, markFlaky, type Labels } from '../../bench/canary-checks';
import type { PageState } from '../../src/messages';

const LABELS: Labels = { total: 3, covered: 3, onScreenUncovered: 0, laterCovered: 0, unmounted: 0, neverOnScreen: 0 };
const state = (over: Partial<PageState> = {}) =>
  ({ enabled: true, units: 20, noUnitsMatched: false, hiddenNow: 3, counts: { sponsored: 3 }, ...over }) as PageState;
const hidden = (inner: string, category = 'sponsored', cls = 'sifter-hidden sifter-collapse') =>
  `<div class="${cls}"><div data-sifter-placeholder="${category}"></div>${inner}</div>`;
const check = (html: string) => {
  document.body.innerHTML = html;
  return checkHides(HIDE_CHECK);
};

describe('false-hide check', () => {
  beforeEach(() => {
    delete (window as unknown as { __canaryHides?: unknown }).__canaryHides;
  });

  it('counts a hidden post that shows no ad label', () => {
    expect(check(hidden('<p>Ad astra, my favourite film</p>'))).toEqual({ checked: 1, unexplained: 1 });
  });

  it.each([
    ['a label word', '<span>Promoted ·</span>'],
    ['a label split over spans', '<div><span>Spon</span><span>sored</span></div>'],
    ['an aria-label', '<span aria-label="Sponsored"></span>'],
    ['an ad link', '<a href="https://www.facebook.com/ads/about/?x=1">i</a>'],
  ])('accepts %s', (_name, inner) => {
    expect(check(hidden(inner))).toEqual({ checked: 1, unexplained: 0 });
  });

  it('ignores posts hidden for another reason, and posts the reader opened', () => {
    expect(check(hidden('<p>x</p>', 'suggested') + hidden('<p>x</p>', 'sponsored', ''))).toEqual({ checked: 0, unexplained: 0 });
  });

  it('counts a post once across sweeps, and lets a late label explain it', () => {
    expect(check(hidden('<p>x</p>')).unexplained).toBe(1);
    expect(checkHides(HIDE_CHECK)).toEqual({ checked: 1, unexplained: 1 });
    document.querySelector('p')!.textContent = 'Ad';
    expect(checkHides(HIDE_CHECK)).toEqual({ checked: 1, unexplained: 0 });
  });
});

describe('verdicts', () => {
  const run = (s: PageState | null, lab = LABELS, hides = { checked: 3, unexplained: 0 }) => judge('x', false, '/', s, lab, true, hides);

  it('passes only when ads were hidden, none missed and every hide is explained', () => {
    expect(run(state()).verdict).toBe('PASS');
    expect(run(state(), LABELS, { checked: 3, unexplained: 1 })).toMatchObject({ verdict: 'WARN', why: expect.stringContaining('possible false hide: 1 of 3') });
  });

  it('fails on no posts and on a missed label', () => {
    expect(run(state({ units: 0 }))).toMatchObject({ verdict: 'FAIL', why: expect.stringContaining('no posts matched') });
    expect(run(state(), { ...LABELS, onScreenUncovered: 2 }).verdict).toBe('FAIL');
    expect(run(null).verdict).toBe('FAIL');
  });

  it('marks a retry that stopped failing as flaky, and leaves a first run alone', () => {
    const rows = [run(state()), run(state({ units: 0 }))];
    expect(markFlaky(rows, 'canary-1.json').map((r) => r.flaky)).toEqual([true, undefined]);
    expect(markFlaky(rows, '')).toBe(rows);
  });
});
