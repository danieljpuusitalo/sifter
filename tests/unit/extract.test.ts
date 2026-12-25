import { describe, expect, it, vi } from 'vitest';
import { adapterFor } from '../../src/adapters/index';
import type { Adapter } from '../../src/adapters/schema';
import { buildPayload, detectMarker, labelReadCounts, renderedText, renderedWithin } from '../../src/extract';
import { hasMarkerLine } from '../../src/rules/markers';

const linkedin = adapterFor('www.linkedin.com') as Adapter;
const google = adapterFor('www.google.com') as Adapter;

function unit(markup: string): Element {
  document.head.innerHTML = '<style>.vh { display: none } .inv { visibility: hidden }</style>';
  document.body.innerHTML = markup;
  return document.body.firstElementChild as Element;
}

const post = (header: string, body = '<p componentkey="b"><span>Body text of the post.</span></p>') =>
  `<div role="listitem" componentkey="update-card-focus1"><div><p componentkey="h1"><span>Some Company</span></p><p componentkey="h2"><span>${header}</span></p></div><div>${body}</div></div>`;

describe('renderedWithin', () => {
  it('sees display:none on the node itself (innerText does not)', () => {
    const u = unit('<div><span class="vh">Promoted</span></div>');
    const span = u.querySelector('span') as HTMLElement;
    expect(span.innerText).toBe('Promoted'); // the spec trap this guards against
    expect(renderedWithin(span, u)).toBe(false);
  });
  it('ignores display:none on the unit itself, which is our own hide', () => {
    const u = unit('<div style="display:none"><span>Promoted</span></div>');
    expect(renderedWithin(u.querySelector('span') as Element, u)).toBe(true);
  });
  it('sees visibility:hidden', () => {
    const u = unit('<div><span class="inv">Promoted</span></div>');
    expect(renderedWithin(u.querySelector('span') as Element, u)).toBe(false);
  });
});

describe('renderedText', () => {
  // innerText forces a full-page layout; the whole point of renderedText is to avoid it.
  const noInnerText = (el: Element) =>
    Object.defineProperty(el, 'innerText', { get: () => { throw new Error('innerText read'); } });

  it('joins a word split around a hidden decoy, without reading innerText', () => {
    const u = unit('<p>Pro<span class="vh">zq</span>moted</p>');
    u.querySelectorAll('*').forEach(noInnerText);
    noInnerText(u);
    expect(renderedText(u)).toBe('Promoted');
  });
  it('drops visibility:hidden text but keeps a visible child of a hidden parent', () => {
    const u = unit('<p><span class="inv">zq<span style="visibility:visible">Ad</span></span></p>');
    expect(renderedText(u)).toBe('Ad');
  });
  it('breaks lines at block boxes and <br>, not at inline ones', () => {
    const u = unit('<div><span>Sofia</span> <span>Lind</span><div>Promoted</div>Follow<br>now</div>');
    expect(renderedText(u).split('\n').map((l) => l.trim()).filter(Boolean)).toEqual(['Sofia Lind', 'Promoted', 'Follow', 'now']);
  });
});

describe('detectMarker on LinkedIn', () => {
  it('hits a header label', () => expect(detectMarker(unit(post('Promoted')), linkedin, 'https://www.linkedin.com/')?.kind).toBe('label'));
  it('hits a label split around a hidden decoy', () =>
    expect(detectMarker(unit(post('Pro<span class="vh">zq</span>moted')), linkedin, 'https://www.linkedin.com/')).not.toBeNull());
  it('misses a hidden label', () =>
    expect(detectMarker(unit(post('<span class="vh">Promoted</span>')), linkedin, 'https://www.linkedin.com/')).toBeNull());
  it('misses the word inside a sentence', () =>
    expect(detectMarker(unit(post('Promoted to CTO this week')), linkedin, 'https://www.linkedin.com/')).toBeNull());

  const deepAd = post(
    'Founder · 2h',
    '<p componentkey="b1"><span>Q4 was:</span></p><p componentkey="b2"><span>Ad</span></p>',
  );
  it('ignores an "Ad" body line past labelNodeLimit', () =>
    expect(detectMarker(unit(deepAd), linkedin, 'https://www.linkedin.com/')).toBeNull());
  it('negative control: without the limit the same post would hide', () =>
    expect(detectMarker(unit(deepAd), { ...linkedin, labelNodeLimit: undefined }, 'https://www.linkedin.com/')).not.toBeNull());
});

describe('suggested on LinkedIn: social lines and Follow/Connect', () => {
  const base = 'https://www.linkedin.com/';
  const on = { suggested: true };
  const EMPTY = '<button aria-label="menu"></button><button aria-label="hide"></button>';
  const social = (verb: string, rest = '') =>
    `<div role="listitem" componentkey="update-card-focus1"><p componentkey="s"><span><a href="/in/x"><strong>Ella Norr</strong></a><span> </span>${verb}</span></p>${EMPTY}<p componentkey="n"><span>Timo Aalto</span></p>${rest}<p componentkey="b"><span>Body.</span></p></div>`;
  const plain = (afterName: string, body: string) =>
    `<div role="listitem" componentkey="update-card-focus1"><p componentkey="n"><span>Timo Aalto</span></p>${EMPTY}<p componentkey="t"><span>Designer · 2h</span></p>${afterName}<p componentkey="b"><span>${body}</span></p></div>`;

  it('hides "<Name> likes this"', () => expect(detectMarker(unit(social('likes this')), linkedin, base, on)?.category).toBe('suggested'));
  it('hides the other reactions and a Dutch one', () => {
    for (const v of ['celebrates this', 'finds this insightful', 'commented on this', 'vindt dit leuk']) {
      expect(detectMarker(unit(social(v)), linkedin, base, on), v).not.toBeNull();
    }
  });
  it('keeps "<Name> reposted this"', () => expect(detectMarker(unit(social('reposted this')), linkedin, base, on)).toBeNull());
  it('needs a name before the ending: a bare "likes this" does not count', () =>
    expect(detectMarker(unit(plain('', 'x').replace('Timo Aalto', 'likes this')), linkedin, base, on)).toBeNull());
  it('keeps a body line ending "likes this": endings read only the top line', () =>
    expect(detectMarker(unit(plain('', 'The dog likes this')), linkedin, base, on)).toBeNull());
  it('negative control: the same body line as the top line would hide', () =>
    expect(detectMarker(unit(plain('', 'x').replace('Timo Aalto', 'The dog likes this')), linkedin, base, on)).not.toBeNull());
  it('hides a Follow or Connect button in the header', () => {
    expect(detectMarker(unit(plain('<button><span>Follow</span></button>', 'Hi.')), linkedin, base, on)).not.toBeNull();
    expect(detectMarker(unit(plain('<button><span>Connect</span></button>', 'Hi.')), linkedin, base, on)).not.toBeNull();
  });
  it('keeps a reshare whose inner author has a Follow button past the header', () =>
    expect(detectMarker(unit(plain('<p componentkey="i"><span>Rune Dahl</span></p><button><span>Follow</span></button>', 'Hi.')), linkedin, base, on)).toBeNull());
  it('keeps a long body with a "Connect" line inside the header window', () =>
    expect(detectMarker(unit(plain('', `${'Long post. '.repeat(30)}<br>Connect`)), linkedin, base, on)).toBeNull());
  it('negative control: the same line in a short body would hide', () =>
    expect(detectMarker(unit(plain('', 'Short post.<br>Connect')), linkedin, base, on)).not.toBeNull());
  it('does nothing with suggested off', () => expect(detectMarker(unit(social('likes this')), linkedin, base)).toBeNull());
});

describe('detectMarker, structural and link markers', () => {
  it('hits a Google text ad structurally', () =>
    expect(detectMarker(unit('<div data-text-ad="1"><a href="https://x.example/">X</a></div>'), google, 'https://www.google.com/')?.kind).toBe(
      'structural',
    ));
  it('hits an ad-click link on a generic site', () =>
    expect(detectMarker(unit('<div><a href="https://www.googleadservices.com/pagead/aclk?a=1">Deal</a></div>'), null, 'https://news.example/')?.kind).toBe(
      'ad-link',
    ));
  it('hits an ad-click link on Google itself', () =>
    expect(detectMarker(unit('<div><a href="https://www.google.com/aclk?sa=l">Deal</a></div>'), google, 'https://www.google.com/')?.kind).toBe(
      'ad-link',
    ));
  it('a social post linking to an ad-click host in its body is not an ad (hard rule 6)', () =>
    expect(
      detectMarker(
        unit(post('Some Company', '<p componentkey="b"><span>How tracking works: <a href="https://ad.doubleclick.net/ddm/clk/1">read this</a></span></p>')),
        linkedin,
        'https://www.linkedin.com/',
      ),
    ).toBeNull());
  it('hits an exact aria-label', () =>
    expect(detectMarker(unit('<div><span aria-label="Sponsored"></span>text</div>'), null, 'https://x.example/')?.kind).toBe('aria'));
  it('returns the aria-label element as node, so the scanner can check it is rendered', () => {
    const u = unit('<div><span aria-label="Sponsored"></span>text</div>');
    expect(detectMarker(u, null, 'https://x.example/')?.node).toBe(u.querySelector('span'));
  });
  it('an aria-label "Ad" on a photo is not a marker on an adapter site (hard rule 6)', () => {
    const x = adapterFor('x.com') as Adapter;
    const tweet = '<article data-testid="tweet"><div data-testid="tweetText"><span>New sign.</span></div><div data-testid="tweetPhoto" aria-label="Ad"><img alt="Ad"></div></article>';
    expect(detectMarker(unit(tweet), x, 'https://x.com/')).toBeNull();
    // positive control: the same markup on a generic opt-in site is a hit
    expect(detectMarker(unit(tweet), null, 'https://x.example/')?.kind).toBe('aria');
  });
  it('the rebuilt X app: only the header label link marks an ad', () => {
    const x = adapterFor('x.com') as Adapter;
    const time = '<a id="r1-time" href="/ad/status/1">2h</a>';
    const row = (social: string, body = 'Hello') =>
      `<li data-index="1"><div role="article"><article>${social}<div id="r1-author"><a href="/ad"><div>Ad</div></a></div><span id="r1-text"><span>${body}</span></span><a href="https://a.example/">Ad</a></article></div></li>`;
    const hit = (html: string) => detectMarker(unit(html), x, 'https://x.com/')?.kind ?? null;
    // The label link on a post with no time is an ad in any language, listed word or not.
    expect(hit(row('<a id="r1-social" href="/acme">Ad</a>'))).toBe('structural');
    expect(hit(row('<a id="r1-social" href="/acme">Publicité</a>'))).toBe('structural');
    expect(hit(row('<a id="r1-social" href="/acme">広告</a>'))).toBe('structural');
    // With a time in the post (an ad quoting another post), the word decides.
    expect(hit(row('<a id="r1-social" href="/acme">Ad</a>' + time))).toBe('label');
    expect(hit(row('<a id="r1-social" href="/ad">Ad reposted</a>' + time))).toBeNull();
    // Neither half is enough alone.
    expect(hit(row('', 'Promoted'))).toBeNull();
    expect(hit(row(time, 'Promoted'))).toBeNull();
    expect(hit(row('<div id="r1-social"><a href="/ad">Ad</a> reposted</div>'))).toBeNull();
  });
  it('ignores a non-marker aria-label', () =>
    expect(detectMarker(unit('<div><span aria-label="Why this ad?"></span>text</div>'), null, 'https://x.example/')).toBeNull());
  it('finds a standalone label on a generic site', () =>
    expect(detectMarker(unit('<div><div><small>Sponsored</small></div><p>Buy things.</p></div>'), null, 'https://x.example/')?.kind).toBe('label'));
});

describe('lazy label reads', () => {
  const base = 'https://www.linkedin.com/';
  const on = { suggested: true };

  describe('no style reads for a unit whose labels cannot match', () => {
    const noHitCard = () =>
      unit(
        '<div role="listitem" componentkey="update-card-focus-1"><p componentkey="n"><span>Priya Shah</span></p><p componentkey="t"><span>2h</span></p><p componentkey="b"><span>Nothing special happens here today.</span></p></div>',
      );
    const hitCard = () =>
      unit(
        '<div role="listitem" componentkey="update-card-focus-1"><p componentkey="n"><span>Promoted</span></p><p componentkey="t"><span>2h</span></p><p componentkey="b"><span>Nothing special happens here today.</span></p></div>',
      );

    it('pays no computed-style read when nothing in the card can carry a hit', () => {
      const cs = vi.spyOn(window, 'getComputedStyle');
      const cv = typeof Element.prototype.checkVisibility === 'function' ? vi.spyOn(Element.prototype, 'checkVisibility') : undefined;
      expect(detectMarker(noHitCard(), linkedin, base, on)).toBeNull();
      expect(cs).not.toHaveBeenCalled();
      cs.mockRestore();
      cv?.mockRestore();
    });

    it('positive control: the same shape with a "Promoted" label hits, and pays for a visibility read', () => {
      // happy-dom's checkVisibility (the fast path renderedWithin takes) resolves style
      // through an internal reference, not the public window.getComputedStyle accessor,
      // so a defineProperty-based spy on window.getComputedStyle never sees it fire even
      // though it does real work (confirmed against a plain `window.getComputedStyle =`
      // reassignment, which does see it). checkVisibility is a plain method, so spy there.
      const cv = vi.spyOn(Element.prototype, 'checkVisibility');
      const hit = detectMarker(hitCard(), linkedin, base, on);
      expect(hit?.category).toBe('sponsored');
      expect(cv).toHaveBeenCalled();
      cv.mockRestore();
    });
  });

  // A hidden "Promoted" decoy leaf still does not hit, and the same span visible
  // hits: already covered above by 'detectMarker on LinkedIn' > 'misses a hidden
  // label' and 'hits a header label'.

  it('hits when the marker sits inside a non-leaf label node', () =>
    expect(detectMarker(unit(post('<span>Promoted</span>')), linkedin, base)?.category).toBe('sponsored'));
  it('misses when that nested marker is itself hidden', () =>
    expect(detectMarker(unit(post('<span class="vh">Promoted</span>')), linkedin, base)).toBeNull());

  it('a hidden first label does not steal the "first" slot from the visible "Sam Doe likes this" line', () => {
    const u = unit(
      '<div role="listitem" componentkey="update-card-focus1"><p componentkey="n0"><span class="vh">Someone</span></p><button aria-label="menu"></button><button aria-label="hide"></button><p componentkey="s"><span>Sam Doe likes this</span></p><p componentkey="b"><span>Body.</span></p></div>',
    );
    const hit = detectMarker(u, linkedin, base, on);
    expect(hit?.category).toBe('suggested');
    expect(hit?.rule).toBe('activity');
  });
  it('positive control: a visible plain-name first label keeps the second line\'s ending from counting', () => {
    const u = unit(
      '<div role="listitem" componentkey="update-card-focus1"><p componentkey="n0"><span>Timo Aalto</span></p><button aria-label="menu"></button><button aria-label="hide"></button><p componentkey="s"><span>Sam Doe likes this</span></p><p componentkey="b"><span>Body.</span></p></div>',
    );
    expect(detectMarker(u, linkedin, base, on)).toBeNull();
  });

  it('an empty button costs nothing, and a real Follow button still hits', () => {
    const u = unit('<div role="listitem" componentkey="update-card-focus1"><button></button><button></button><button>Follow</button></div>');
    const hit = detectMarker(u, linkedin, base, on);
    expect(hit?.rule).toBe('follow');
  });
  describe('a wanted word written inside a longer word is not a candidate', () => {
    // On a live feed most label spans with children are post text, and "ad" sits
    // inside "read", "already", "loading": each paid a style read for nothing.
    const styledFor = (header: string) => {
      const before = labelReadCounts.styled;
      const cv = vi.spyOn(Element.prototype, 'checkVisibility');
      const hit = detectMarker(unit(post(header)), linkedin, base);
      const calls = cv.mock.calls.length;
      cv.mockRestore();
      return { hit, styled: labelReadCounts.styled - before, calls };
    };

    it('"ad" inside words, in one text node or split across two, pays no style read', () => {
      for (const header of ['<b>Already</b> read', 'Adobe <b>news</b>', 'Repro<b>moted</b>', 'Pro<b>motedly</b>', 'Gladly <b>so</b>']) {
        const r = styledFor(header);
        expect(r.hit, header).toBeNull();
        expect(r.styled, header).toBe(0);
        expect(r.calls, header).toBe(0);
      }
    });
    it('positive control: the word standing alone in a text node still pays its read, and still hits', () => {
      const alone = styledFor('Read <b>Ad</b>');
      expect(alone.styled).toBe(1);
      expect(alone.calls).toBeGreaterThan(0);
      expect(alone.hit).toBeNull(); // the line is "Read Ad", not "Ad"
      const hit = styledFor('<b>Promoted</b> ·');
      expect(hit.styled).toBe(1);
      expect(hit.hit?.category).toBe('sponsored');
    });
    it('a word spliced around a hidden decoy, or across text nodes at a boundary, is still read', () => {
      // A hit must come through the style read (styled 1): an unread label's raw text
      // hitting would mean a hidden decoy could hide a post unchecked.
      const read = (header: string) => {
        const r = styledFor(header);
        expect(r.styled, header).toBe(1);
        return r.hit?.category;
      };
      expect(read('Pro<span class="vh">zq</span>moted')).toBe('sponsored');
      // Edge punctuation written right against the word is trimmed by labelKey, so it is a boundary.
      expect(read('·Pro<b>moted</b>')).toBe('sponsored');
      expect(read('<b>(Promoted)</b>')).toBe('sponsored');
      // The decoy is a letter, but in its own text node: hidden, the rest reads "Promoted".
      expect(read('Pro<span class="vh">x</span>moted')).toBe('sponsored');
      // Letters in a neighbouring text node may be hidden, so they never rule a match out.
      expect(styledFor('Re<b>pro</b>moted').styled).toBe(1);
      expect(styledFor('<i>Gl</i>ad').styled).toBe(1);
    });
    it('over random spliced headers, every rendered hit is read and found, and nothing else hits', () => {
      // Seeded, so a failure reproduces. Each header is text nodes built from marker
      // fragments, letters and punctuation, some hidden: the truth is the visible join.
      let seed = 20261004;
      const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
      const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)] as T;
      const FRAGS = ['pro', 'moted', 'Promoted', 'ad', 'Ad', 'ads', 're', 'x', '·', ' ', '\n', 's', 'spon', 'sored', 'a', 'd', '1', '(', ')', 'ly'];
      let truthHits = 0;
      let skipped = 0;
      for (let i = 0; i < 400; i++) {
        const pieces = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => ({
          text: Array.from({ length: 1 + Math.floor(rand() * 2) }, () => pick(FRAGS)).join(''),
          hidden: rand() < 0.3,
        }));
        const header = pieces.map((p) => `<b${p.hidden ? ' class="vh"' : ''}>${p.text}</b>`).join('');
        const truth = hasMarkerLine(pieces.filter((p) => !p.hidden).map((p) => p.text).join(''));
        const r = styledFor(header);
        if (truth) {
          truthHits++;
          expect(r.styled, header).toBe(1);
          expect(r.hit?.category, header).toBe('sponsored');
        } else {
          expect(r.hit, header).toBeNull();
          if (r.styled === 0) skipped++;
        }
      }
      // Both sides exercised: rendered hits that must be read, and misses settled without a read.
      expect(truthHits).toBeGreaterThan(10);
      expect(skipped).toBeGreaterThan(10);
    });
  });

  it('a unit with only empty buttons makes no computed-style reads', () => {
    const cs = vi.spyOn(window, 'getComputedStyle');
    const u = unit('<div role="listitem" componentkey="update-card-focus1"><button></button><button></button></div>');
    expect(detectMarker(u, linkedin, base, on)).toBeNull();
    expect(cs).not.toHaveBeenCalled();
    cs.mockRestore();
  });
});

describe('buildPayload (rule 3: only capped unit text leaves)', () => {
  it('caps text, drops query strings and same-host links', () => {
    const u = unit(
      post('Promoted', `<p componentkey="b"><span>${'word '.repeat(400)}</span></p><a href="https://shop.example/p?utm_source=li&id=9">Learn more</a><a href="/in/me">me</a>`),
    );
    const p = buildPayload('u1', u, linkedin, 'www.linkedin.com', 'https://www.linkedin.com/');
    expect(p.text.length).toBeLessThanOrEqual(600);
    expect(p.linkHosts).toEqual(['shop.example']);
    expect(JSON.stringify(p)).not.toContain('utm_source');
    expect(p.hasCta).toBe(true);
    expect(p.labels).toContain('Promoted');
  });
});
