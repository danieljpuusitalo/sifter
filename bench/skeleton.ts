import { Window } from 'happy-dom';
import { RAW_ADAPTERS } from '../src/adapters/index';
import { isMarkerText } from '../src/rules/markers';

// Turns a live page into a structure-only skeleton: what `pnpm canary` saves when a site
// breaks, so the rules can be repaired without anyone's posts being stored or read.
//
// Everything is dropped unless it is on a list of what may stay:
//   kept      tag names, class names, attribute names, roles, and text or labels that
//             are exactly an ad label word ("Ad", "Sponsored")
//   masked    every other attribute value: words outside STRUCTURE_WORDS become `x` and
//             digits become `0`, so `_r_11_-social` stays usable as `[id$="-social"]`
//             while `UserAvatar-Container-<handle>` loses the handle
//   dropped   all other text (it reads "text"), scripts, styles, comments, form values,
//             query strings, unknown hosts
//
// The masking is a list of what may stay, not of what must go: a new kind of private
// value is masked because nobody listed it. That also keeps instructions planted in a
// post away from the agent that reads the file. The raw page is only ever in memory.

/**
 * Words that describe page structure. Anything else in an attribute value is masked.
 * Nouns a developer names an element by; keep verbs, names and small talk out.
 */
const STRUCTURE_WORDS = new Set(
  `action actions activity actor ad ads advert advertisement advertiser aria article aside attachment attachments
  author avatar badge banner bar body bottom box button byline caption card carousel cell column comment comments
  component container content context counts cta data description desktop details dialog dir engagement entity
  external facepile feed feedback focus footer frame grid group header heading home icon image index inline inner
  input item items label layout left like likes link list listitem live main media menu message meta metadata mobile
  modal module name nav navigation notification outer overlay page pagelet pane panel photo placement player post
  posts presentation primary profile promo promoted promotion quote rail react reaction reactions region reply
  repost reposted right role root row scroll search secondary section shell sidebar slot social sponsor sponsored
  status sticky stories story subtitle suggested suggestion tab tablist text thread threads thumbnail time timeline
  timestamp title toolbar top tracking tray trigger tweet tweets unit update updates url user username video
  view viewport virtual widget wrapper`.split(/\s+/),
);

/**
 * The only path parts a link keeps: the sites' own routes. Not STRUCTURE_WORDS, because a
 * handle can be made of those (`/PageIndex` was a real advertiser).
 */
const URL_SEGMENTS = new Set(
  `aclk ads about ig_redirect i p in r t home search explore status statuses post posts comments feed update company
  school groups events jobs notifications messages messaging settings photo video videos reel reels stories hashtag
  premium trending analytics lists bookmarks photos permalink watch marketplace login help tos privacy`.split(/\s+/),
);

/** Hosts a link may keep: the sites themselves and the ad-click hosts. Any other reads `x.example`. */
const KNOWN_HOSTS = new Set([
  ...RAW_ADAPTERS.flatMap((a) => a.hosts),
  'googleadservices.com',
  'doubleclick.net',
  'facebook.com',
  'l.facebook.com',
  'l.instagram.com',
]);

/**
 * Whole values our own selectors already quote ("Who to follow", "cellInnerDiv").
 * They are public in this repo, so keeping an exact match gives nothing away, and
 * it shows which of the old markers survived.
 */
const KNOWN_VALUES = new Set(
  RAW_ADAPTERS.flatMap((a) => {
    const { verified: _verified, ...rules } = a as Record<string, unknown>;
    return [...JSON.stringify(rules).matchAll(/\\"([^"\\]{2,60})\\"/g)].map((m) => m[1]!);
  }),
);

const URL_ATTRS = new Set(['href', 'src', 'action', 'poster', 'cite', 'data-href', 'data-url', 'xlink:href']);
const DROP_ATTRS = /^(on.*|srcset|srcdoc|nonce|integrity|content|value|placeholder|data-sifter.*|data-canary-(?!missed$).*)$/;
const PLAIN_ATTRS = new Set([
  'action', 'alt', 'class', 'colspan', 'dir', 'draggable', 'for', 'hidden', 'href', 'id', 'lang', 'name', 'part',
  'rel', 'role', 'rowspan', 'shadowrootmode', 'slot', 'src', 'style', 'tabindex', 'target', 'title', 'type',
]);
/** Values that are one of a few fixed words by spec. */
const ENUM_VALUES = /^(true|false|none|auto|ltr|rtl|_blank|_self|polite|assertive|off|page|button|submit|menu|dialog|listbox)$/;
const REL_WORDS = new Set(['sponsored', 'nofollow', 'noopener', 'noreferrer', 'ugc', 'external', 'author']);
const DROP_TAGS = new Set(['script', 'style', 'link', 'meta', 'noscript', 'base', 'object', 'embed']);
/** Kept as an empty element: the inside is drawing or a foreign document. */
const EMPTY_TAGS = new Set(['svg', 'iframe', 'canvas', 'video', 'audio', 'picture', 'math', 'select', 'textarea']);
const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'source', 'track', 'wbr', 'area', 'col']);
const HTML_TAGS = new Set(
  `a abbr address area article aside audio b bdi bdo blockquote body br button canvas caption cite code col colgroup
  data dd del details dfn dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup
  hr html i iframe img input ins kbd label legend li main map mark math menu meter nav ol optgroup option output p
  picture pre progress q s samp search section select slot small source span strong sub summary sup svg table tbody td
  template textarea tfoot th thead time tr track u ul var video wbr`.split(/\s+/),
);

/** Of a long run of siblings, how many ordinary ones and how many ad-labelled ones stay. */
const KEEP_PLAIN = 8;
const KEEP_LABELLED = 8;
const LONG_RUN = 14;
const MAX_CLASSES = 12;

function maskWord(word: string): string {
  return STRUCTURE_WORDS.has(word.toLowerCase()) ? word : 'x';
}

/** Splits on camelCase and punctuation, keeps structure words, blanks the rest. */
export function maskValue(raw: string): string {
  if (raw === '' || ENUM_VALUES.test(raw) || KNOWN_VALUES.has(raw)) return raw;
  const out = raw
    .slice(0, 200)
    .normalize('NFC')
    .replace(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+|[^A-Za-z\d]+/g, (part) => {
      if (/^\d/.test(part)) return '0';
      if (/^[A-Za-z]/.test(part)) return maskWord(part);
      return part.replace(/[^\s_:./-]/g, '').replace(/\s+/g, ' ');
    })
    .replace(/x{2,}/g, 'x')
    .replace(/(x[ _:./-])(?:x[ _:./-])+/g, '$1');
  return out.slice(0, 80);
}

function maskUrl(raw: string, base: string): string {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return 'x';
  }
  if (!/^https?:$/.test(url.protocol)) return `${/^(data|blob|javascript|mailto|tel):$/.test(url.protocol) ? url.protocol : 'x:'}`;
  const path = url.pathname
    .split('/')
    .slice(0, 6)
    .map((s) => (s === '' || URL_SEGMENTS.has(s) ? s : 'x'))
    .join('/');
  if (!/^[a-z][a-z\d+.-]*:|^\/\//i.test(raw)) return path;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return `https://${KNOWN_HOSTS.has(url.hostname.toLowerCase()) ? url.hostname.toLowerCase() : KNOWN_HOSTS.has(host) ? `www.${host}` : 'x.example'}${path}`;
}

/** An exact ad label survives; every other text is only known to exist. */
function maskText(raw: string): string {
  const t = raw.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return isMarkerText(t) && /^[\p{L} ·:]{2,20}$/u.test(t) ? t : 'text';
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Handles and slugs the page links to. One can be built from structure words (PageIndex), so
 * they are masked by name too. A single structure word is left out: "time" names nobody, and
 * blanking it because someone linked to /time cost the skeleton X's `-time` ids.
 */
function linkedNames(doc: Document, base: string): Set<string> {
  const names = new Set<string>();
  const visit = (root: ParentNode): void => {
    for (const el of Array.from(root.querySelectorAll('[href], template'))) {
      if (el.localName === 'template') visit((el as HTMLTemplateElement).content);
      try {
        for (const part of new URL(el.getAttribute('href') ?? '', base).pathname.split('/')) {
          const name = decodeURIComponent(part).replace(/^@/, '');
          const known = URL_SEGMENTS.has(name) || STRUCTURE_WORDS.has(name.toLowerCase());
          if (name.length > 2 && !known) names.add(name.toLowerCase());
        }
      } catch {
        // not a link
      }
    }
  };
  visit(doc);
  return names;
}

/** `maskValue`, after blanking any linked name that stands as a whole part of the value. */
function maskAttr(value: string, names: ReadonlySet<string>): string {
  if (KNOWN_VALUES.has(value)) return value;
  if (names.has(value.toLowerCase())) return 'x';
  return maskValue(value.replace(/[A-Za-z\d_]+/g, (part) => (names.has(part.toLowerCase()) ? 'x' : part)));
}

function attrsOf(el: Element, base: string, names: ReadonlySet<string>): string {
  const custom = el.localName.includes('-');
  let out = '';
  for (const { name: rawName, value } of Array.from(el.attributes)) {
    const name = rawName.toLowerCase();
    if (DROP_ATTRS.test(name) || !/^[a-z][a-z\d:-]{0,40}$/.test(name)) continue;
    // Broken markup turns text into attribute names, so names are held to known shapes too.
    // A custom element's attributes are the site's own API (`<shreddit-ad-post promoted>`).
    if (!PLAIN_ATTRS.has(name) && !/^(aria|data)-/.test(name) && name !== 'componentkey' && !custom) continue;
    let v: string;
    if (name === 'class') {
      const classes = value.split(/\s+/).filter((c) => /^[A-Za-z_-][\w:-]{0,39}$/.test(c));
      v = classes.slice(0, MAX_CLASSES).join(' ');
      if (classes.length > MAX_CLASSES) out += ` data-skeleton-more-classes="${classes.length - MAX_CLASSES}"`;
      if (!v) continue;
    } else if (name === 'style') {
      if (!/display\s*:\s*none/i.test(value)) continue;
      v = 'display:none';
    } else if (name === 'lang') v = /^[a-z]{2,3}(-[A-Za-z]{2})?$/.test(value) ? value : 'x';
    else if (name === 'rel') v = value.split(/\s+/).filter((r) => REL_WORDS.has(r)).join(' ');
    else if (name === 'data-canary-missed') v = '';
    else if (name === 'shadowrootmode') v = value === 'open' ? 'open' : 'closed';
    else if (URL_ATTRS.has(name)) v = maskUrl(value, base);
    else if (/^(aria-label|aria-description|aria-roledescription|alt|title)$/.test(name)) {
      v = KNOWN_VALUES.has(value) ? value : maskText(value);
    } else v = maskAttr(value, names);
    out += v === '' ? ` ${name}` : ` ${name}="${escapeHtml(v)}"`;
  }
  return out;
}

export type SkeletonMeta = {
  site: string;
  host: string;
  path: string;
  version: string;
  at: string;
  /** Why the canary failed: one of its own fixed sentences. */
  why: string;
};

/** A page's private parts removed, its structure kept. `html` is the page's outer HTML, shadow roots as templates. */
export function skeletonize(html: string, meta: SkeletonMeta): string {
  const base = `https://${meta.host}/`;
  const window = new Window({
    url: base,
    settings: { disableJavaScriptEvaluation: true, disableCSSFileLoading: true, disableIframePageLoading: true },
  });
  try {
    const doc = new window.DOMParser().parseFromString(html, 'text/html') as unknown as Document;
    const names = linkedNames(doc, base);
    const labelled = new Map<Node, boolean>();
    const kids = (n: Node): Node[] => {
      const content = (n as HTMLTemplateElement).localName === 'template' ? (n as HTMLTemplateElement).content : undefined;
      const shadow = (n as Element).shadowRoot;
      return [...(shadow ? [shadow as Node] : []), ...Array.from((content ?? n).childNodes)];
    };
    const hasLabel = (n: Node): boolean => {
      let known = labelled.get(n);
      if (known === undefined) {
        known =
          n.nodeType === 3
            ? isMarkerText(n.textContent ?? '')
            : (n.nodeType === 1 && ((n as Element).hasAttribute('data-canary-missed') || isMarkerText((n as Element).getAttribute('aria-label') ?? ''))) ||
              kids(n).some(hasLabel);
        labelled.set(n, known);
      }
      return known;
    };

    const lines: string[] = [];
    const write = (n: Node, depth: number): void => {
      const pad = ' '.repeat(Math.min(depth, 60));
      if (n.nodeType === 3) {
        const t = maskText(n.textContent ?? '');
        if (t) lines.push(pad + escapeHtml(t));
        return;
      }
      if (n.nodeType === 11) {
        lines.push(`${pad}<template shadowrootmode="open">`);
        writeAll(Array.from(n.childNodes), depth + 1);
        lines.push(`${pad}</template>`);
        return;
      }
      if (n.nodeType !== 1) return;
      const el = n as Element;
      const raw = el.localName.toLowerCase();
      if (DROP_TAGS.has(raw) || el.hasAttribute('data-sifter-placeholder')) return;
      // An unknown plain tag is text that looked like markup; a hyphenated one is the site's component.
      const tag = HTML_TAGS.has(raw) || /^[a-z]+(-[a-z\d]+){1,6}$/.test(raw) ? raw : 'span';
      const open = `${pad}<${tag}${attrsOf(el, base, names)}>`;
      if (VOID_TAGS.has(tag)) {
        lines.push(open);
        return;
      }
      const inner = EMPTY_TAGS.has(tag) ? [] : kids(el);
      const only = inner.length === 1 && inner[0]!.nodeType === 3 ? maskText(inner[0]!.textContent ?? '') : null;
      if (inner.length === 0 || only !== null) {
        lines.push(`${open}${escapeHtml(only ?? '')}</${tag}>`);
        return;
      }
      lines.push(open);
      writeAll(inner, depth + 1);
      lines.push(`${pad}</${tag}>`);
    };
    const writeAll = (nodes: Node[], depth: number): void => {
      // Only a run of the same tag is a feed; a header's mixed children all stay.
      const perTag = new Map<string, number>();
      for (const n of nodes) perTag.set(n.nodeName, (perTag.get(n.nodeName) ?? 0) + 1);
      let plain = 0;
      let ads = 0;
      let skipped = 0;
      for (const n of nodes) {
        const inRun = n.nodeType === 1 && perTag.get(n.nodeName)! > LONG_RUN;
        if (inRun && (hasLabel(n) ? ++ads > KEEP_LABELLED : ++plain > KEEP_PLAIN)) skipped++;
        else write(n, depth);
      }
      if (skipped) lines.push(`${' '.repeat(Math.min(depth, 60))}<!-- ${skipped} more siblings left out -->`);
    };
    writeAll(Array.from(doc.body?.childNodes ?? []), 1);

    const lang = doc.documentElement.getAttribute('lang') ?? '';
    return `<!doctype html>
<!--
  Structure-only skeleton of ${meta.site}, saved by the canary. Not a page and not a fixture.
  Sifter ${meta.version}, ${meta.at}. Verdict: ${meta.why}.
  Text reads "text" unless it was exactly an ad label. In attribute values, "x" and "0" stand
  for a masked word and number: never write a selector that needs one. Class names are real,
  but generated ones change with every build of the site. data-canary-missed marks a label
  that reached the screen uncovered.
-->
<html${/^[a-z]{2}(-[A-Za-z]{2})?$/.test(lang) ? ` lang="${lang}"` : ''}>
<head>
<meta name="sifter-host" content="${meta.host}">
<meta name="sifter-path" content="${maskValue(meta.path)}">
</head>
<body>
${lines.join('\n')}
</body>
</html>
`;
  } finally {
    void window.happyDOM.close();
  }
}
