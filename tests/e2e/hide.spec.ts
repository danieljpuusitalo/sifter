import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { settleInstall } from './install';

// Loads the real built extension (.output/chrome-mv3) into Chromium, serves the
// public fixtures at the real site URLs, and blocks every other request, so no
// test ever touches a live site.

// The service worker's `chrome` global, as far as these tests use it (the code runs
// inside the extension via sw.evaluate, not in Node).
declare const chrome: {
  storage: { local: { get(k: string): Promise<Record<string, unknown>>; set(v: Record<string, unknown>): Promise<void> } };
  tabs: {
    query(q: { url: string }): Promise<Array<{ id?: number }>>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  runtime: { sendMessage(message: unknown): Promise<unknown> };
};

const EXT = resolve('.output/chrome-mv3');
const FIXTURES: Record<string, string> = {
  'www.linkedin.com': 'linkedin-feed.html',
  'www.google.com': 'google-search.html',
  'www.reddit.com': 'reddit-home.html',
  'x.com': 'x-home.html',
  'www.instagram.com': 'instagram-feed.html',
  'www.facebook.com': 'facebook-feed.html',
  'www.threads.com': 'threads-feed.html',
};

/** The path the fixture was captured at (`<meta name="sifter-path">`, default `/`): suggested hiding is scoped by path. */
const fixturePath = (file: string) =>
  /<meta\s+name="sifter-path"\s+content="([^"]+)"/.exec(readFileSync(join('fixtures', 'public', file), 'utf8'))?.[1] ?? '/';

const test = base.extend<{ context: BrowserContext; page: Page }>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === 'chrome-extension:') return route.continue(); // the extension's own pages
      const file = FIXTURES[url.hostname];
      if (url.protocol === 'https:' && file && route.request().resourceType() === 'document') {
        return route.fulfill({ contentType: 'text/html', body: readFileSync(join('fixtures', 'public', file), 'utf8') });
      }
      return route.abort();
    });
    // Wait for the service worker so storage and messaging are up before the first page.
    if (context.serviceWorkers().length === 0) await context.waitForEvent('serviceworker');
    await settleInstall(context);
    await use(context);
    await context.close();
  },
  page: async ({ context }, use) => {
    const page = await context.newPage();
    await use(page);
  },
});

const card = (page: Page, key: string) => page.locator(`[componentkey^="update-card-focus${key}"]`);
const placeholderFor = (page: Page, key: string) =>
  page.locator(`[componentkey^="update-card-focus${key}"] > [data-sifter-placeholder]`);
// The unit itself keeps a real box now (the placeholder lives inside it), so Playwright's
// box-based toBeHidden()/toBeVisible() no longer says whether Sifter hid it. Assert the
// class it actually toggles instead.
const expectHidden = (page: Page, key: string) => expect(card(page, key)).toHaveClass(/\bsifter-hidden\b/);
const expectShown = (page: Page, key: string) => expect(card(page, key)).not.toHaveClass(/\bsifter-hidden\b/);

test('hides sponsored units and leaves organic ones on every launch site', async ({ page }) => {
  for (const [host, file] of Object.entries(FIXTURES)) {
    await page.goto(`https://${host}${fixturePath(file)}`);
    await expect(page.locator('.sifter-hidden').first(), file).toBeAttached();
    // Decisions land in idle slices, so the page converges rather than flipping at once.
    const wrong = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-gold]'))
          .filter((el) => el.classList.contains('sifter-hidden') !== (el.getAttribute('data-gold') === 'sponsored'))
          .map((el) => (el.textContent ?? '').trim().slice(0, 50)),
      );
    await expect.poll(wrong, { message: file, timeout: 5000 }).toEqual([]);
  }
});

// X serves two web apps at one URL, so the rebuilt one can't sit in FIXTURES (one file per host).
test('the rebuilt X app: hides promoted posts, and using the bar never opens the post', async ({ context, page }) => {
  const file = 'x-home-new.html';
  await context.route('https://x.com/**', (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({ contentType: 'text/html', body: readFileSync(join('fixtures', 'public', file), 'utf8') })
      : route.abort(),
  );
  await page.goto(`https://x.com${fixturePath(file)}`);
  const hidden = () => page.evaluate(() => Array.from(document.querySelectorAll('.sifter-hidden')).map((el) => el.getAttribute('data-index')));
  await expect.poll(hidden, { timeout: 5000 }).toEqual(['1', '5']);

  // The whole card opens the post on X. The bar sits outside it, so neither the bar nor its buttons may reach it.
  await page.evaluate(() => {
    for (const card of document.querySelectorAll('[role="article"]'))
      for (const type of ['click', 'keydown']) card.addEventListener(type, () => document.body.setAttribute('data-opened', type));
  });
  const bar = page.locator('li[data-index="1"] > [data-sifter-placeholder]');
  await bar.click({ position: { x: 4, y: 4 } });
  await bar.locator('[data-act="show"]').press('Enter');
  await expect.poll(hidden).toEqual(['5']);
  await expect(page.locator('body')).not.toHaveAttribute('data-opened');
  // Positive control: the listener does fire for the card itself.
  await page.locator('li[data-index="0"] [role="article"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', 'click');
});

test('the placeholder is styled by its shared constructed sheet', async ({ page }) => {
  await page.goto('https://www.linkedin.com/');
  // Decisions land in idle slices; wait for the page to converge on all 3 sponsored units.
  await expect(page.locator('[data-sifter-placeholder]')).toHaveCount(3);
  const styled = await page.evaluate(() => {
    const hosts = Array.from(document.querySelectorAll('[data-sifter-placeholder]'));
    return hosts.map((host) => {
      const root = host.shadowRoot!;
      const row = root.querySelector('.row') as HTMLElement;
      return {
        styleElements: root.querySelectorAll('style').length,
        adopted: root.adoptedStyleSheets.length,
        display: getComputedStyle(row).display,
      };
    });
  });
  expect(styled.length).toBeGreaterThan(1);
  for (const s of styled) expect(s).toEqual({ styleElements: 0, adopted: 1, display: 'flex' });
});

test('Show reveals the unit for this page only, and Hide puts it back', async ({ page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  await expect(placeholderFor(page, '1002')).toContainText('Hidden sponsored post');
  await placeholderFor(page, '1002').locator('[data-act="show"]').click();
  await expectShown(page, '1002');
  // The placeholder stays, now as a reversible "Showing…" bar with a Hide button.
  await expect(placeholderFor(page, '1002')).toContainText('Showing hidden sponsored post');
  await expect(placeholderFor(page, '1002').locator('[data-act="hide"]')).toBeVisible();

  await placeholderFor(page, '1002').locator('[data-act="hide"]').click();
  await expectHidden(page, '1002');
  await expect(placeholderFor(page, '1002')).toContainText('Hidden sponsored post');

  await page.reload();
  await expectHidden(page, '1002');
});

test('"Not an ad" reveals the unit and remembers it across reloads', async ({ page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1004');
  await placeholderFor(page, '1004').locator('[data-act="not-ad"]').click();
  await expectShown(page, '1004');

  await page.reload();
  await expectHidden(page, '1002'); // the extension is running
  await expectShown(page, '1004'); // and the override held
  await expect(placeholderFor(page, '1004')).toHaveCount(0);
});

test('popup renders, and the page reports counts to it', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');

  // The message the popup sends to the active tab, sent from the service worker.
  // Decisions land in idle slices, so poll until the page has converged.
  const [sw] = context.serviceWorkers();
  const pageState = () =>
    sw!.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.linkedin.com/*' });
      return chrome.tabs.sendMessage(tabs[0]!.id!, { type: 'sifter:getPageState' });
    });
  await expect
    .poll(pageState, { timeout: 5000 })
    .toMatchObject({ siteKey: 'linkedin.com', enabled: true, adapter: 'linkedin', counts: { sponsored: 3 }, hiddenNow: 3 });

  const id = new URL(sw!.url()).host;
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.getByRole('heading', { name: 'Sifter' })).toBeVisible();
  await expect(popup.getByText('nothing leaves your browser')).toBeVisible();
});

test('units added by infinite scroll are hidden too', async ({ page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  await page.evaluate(() => {
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<div role="listitem" componentkey="update-card-focus3001x"><div><p componentkey="s1"><span>Late Co</span></p><p componentkey="s2"><span>Promoted</span></p></div><p componentkey="s3"><span>Scrolled-in ad.</span></p></div>' +
      '<div role="listitem" componentkey="update-card-focus3002x"><div><p componentkey="s4"><span>A Person</span></p><p componentkey="s5"><span>Teacher · 1h</span></p></div><p componentkey="s6"><span>Scrolled-in organic post.</span></p></div>';
    document.querySelector('[data-testid="mainFeed"]')?.append(wrap);
  });
  await expectHidden(page, '3001');
  await expectShown(page, '3002');
});

/** Change stored settings from the service worker, as the options page would. */
async function patchSettings(context: BrowserContext, patch: Record<string, unknown>) {
  const [sw] = context.serviceWorkers();
  await sw!.evaluate(async (p) => {
    const got = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...((got.settings as object) ?? {}), ...p } });
  }, patch);
}

test('turning on "suggested" in settings hides suggested units in open tabs', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  await expectShown(page, '1009'); // suggested is off by default
  await patchSettings(context, { categories: { sponsored: true, suggested: true, custom: true } });
  await expectHidden(page, '1009');
  await expect(placeholderFor(page, '1009')).toContainText('Hidden suggestion');
  await expectShown(page, '1010'); // "suggested" in the body is not a label
});

test('muted words and element rules hide as "custom"', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  await patchSettings(context, { mutedWords: ['sourdough', 'interviews'], rulesText: 'linkedin.com##[componentkey^="update-card-focus1005"]' });
  await expectHidden(page, '1009'); // "user interviews"
  await expectHidden(page, '1005'); // element rule
  await expectShown(page, '1001');
});

test('"Hide this post" from the context menu hides the unit and remembers it', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  // A real right-click, not dispatchEvent: the content script now ignores an
  // untrusted contextmenu event, and dispatchEvent's is never trusted.
  await card(page, '1001').locator('span').first().click({ button: 'right' });
  const [sw] = context.serviceWorkers();
  const res = await sw!.evaluate(async () => {
    const tabs = await chrome.tabs.query({ url: 'https://www.linkedin.com/*' });
    return chrome.tabs.sendMessage(tabs[0]!.id!, { type: 'sifter:hideTarget' });
  });
  expect(res).toEqual({ ok: true });
  await expectHidden(page, '1001');
  // A settings change re-decides every unit, the hidden ones included: the stored hide must still match.
  await patchSettings(context, { hideMode: 'collapse', mutedWords: ['zzz-unused'] });
  await page.waitForTimeout(600);
  await expectHidden(page, '1001');
  await page.reload();
  await expectHidden(page, '1002');
  await expectHidden(page, '1001');
});

test('options page: global category, per-site override and rule validation reach open tabs', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectHidden(page, '1002');
  await expectShown(page, '1009');

  const id = new URL(context.serviceWorkers()[0]!.url()).host;
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html`);
  await expect(options.getByRole('row')).toHaveCount(8); // header + 7 launch sites

  await options.getByRole('checkbox', { name: /Suggested posts/ }).check();
  await expectHidden(page, '1009');

  // A site's own setting beats the global one.
  await options.getByRole('combobox', { name: 'Suggested posts on LinkedIn' }).selectOption('off');
  await expectShown(page, '1009');
  await expectHidden(page, '1002');

  // A bad rule is reported and skipped; the good one still applies.
  await options.getByRole('textbox', { name: /Element rules/ }).fill('linkedin.com##[componentkey^="update-card-focus1005"]\nlinkedin.com##div[[');
  await expect(options.getByText('Line 2:')).toBeVisible();
  // No click: the filters save themselves once the typing pauses.
  await expect(options.getByRole('status')).toContainText('1 rule');
  await expectHidden(page, '1005');
});

// Live report, 2026-10-01: muted words typed and never saved read as "muted words
// don't work". Typing alone must reach the open tab, and so must leaving the page
// before the pause is over.
test('options page: muted words save as you type, and on leaving the page', async ({ context, page }) => {
  await page.goto('https://www.linkedin.com/');
  await expectShown(page, '1001');
  const id = new URL(context.serviceWorkers()[0]!.url()).host;
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html`);
  const words = options.getByRole('textbox', { name: /Muted words/ });

  await words.pressSequentially('copywriting');
  await expect(options.getByRole('status')).toContainText('1 muted word');
  await expectHidden(page, '1001');

  // Leaving at once, before the pause, still saves.
  await words.fill('');
  await words.pressSequentially('sourdough');
  await options.close();
  await expectShown(page, '1001');
  const stored = await context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.get('settings'));
  expect((stored as { settings: { mutedWords: string[] } }).settings.mutedWords).toEqual(['sourdough']);
});

test('sifter:setOverride rejects a malformed fingerprint or action instead of storing it', async ({ context, page }) => {
  // A service worker can't message itself, so send from an extension page, which
  // the background trusts the same way it trusts the popup and options page.
  const [sw] = context.serviceWorkers();
  const id = new URL(sw!.url()).host;
  await page.goto(`chrome-extension://${id}/popup.html`);
  const send = (msg: unknown) => page.evaluate((m) => chrome.runtime.sendMessage(m), msg);
  await expect(send({ type: 'sifter:setOverride', hostname: 'linkedin.com', fp: 'abc123', action: 'hide' })).resolves.toEqual({ ok: true });
  await expect(send({ type: 'sifter:setOverride', hostname: 'linkedin.com', fp: '../../etc/passwd', action: 'hide' })).resolves.toEqual({
    error: 'invalid override',
  });
  await expect(send({ type: 'sifter:setOverride', hostname: 'linkedin.com', fp: 'abc123', action: 'delete-everything' })).resolves.toEqual({
    error: 'invalid override',
  });
  const stored = await sw!.evaluate(async () => chrome.storage.local.get('overrides'));
  expect(Object.keys((stored['overrides'] as Record<string, Record<string, unknown>>)['linkedin.com'] ?? {})).toEqual(['abc123']);
});

test('sifter:setSelf stores a well-formed profile id, rejects anything else, and forgets on null', async ({ context, page }) => {
  const [sw] = context.serviceWorkers();
  const id = new URL(sw!.url()).host;
  await page.goto(`chrome-extension://${id}/popup.html`);
  const send = (msg: unknown) => page.evaluate((m) => chrome.runtime.sendMessage(m), msg);
  const self = async () => {
    const stored = await sw!.evaluate(async () => chrome.storage.local.get('settings'));
    return (stored as { settings?: { sites?: Record<string, { self?: string }> } }).settings?.sites?.['linkedin.com']?.self;
  };
  // Kept only while suggested is on: with it off the id is ignored (answered ok, nothing stored).
  await expect(send({ type: 'sifter:setSelf', hostname: 'www.linkedin.com', id: 'test-viewer' })).resolves.toEqual({ ok: true });
  expect(await self(), 'suggested is off').toBeUndefined();
  await patchSettings(context, { categories: { sponsored: true, suggested: true, custom: true } });
  await expect(send({ type: 'sifter:setSelf', hostname: 'www.linkedin.com', id: 'test-viewer' })).resolves.toEqual({ ok: true });
  expect(await self()).toBe('test-viewer');
  await expect(send({ type: 'sifter:setSelf', hostname: 'www.linkedin.com', id: 'a"]{}' })).resolves.toEqual({ error: 'invalid id' });
  expect(await self(), 'a rejected id leaves the stored one').toBe('test-viewer');
  await expect(send({ type: 'sifter:setSelf', hostname: 'www.linkedin.com', id: null })).resolves.toEqual({ ok: true });
  expect(await self()).toBeUndefined();
});

test('switching a site off shows everything on it', async ({ context, page }) => {
  await page.goto('https://x.com/');
  await expect(page.locator('.sifter-hidden')).toHaveCount(2);
  await patchSettings(context, { sites: { 'x.com': { enabled: false } } });
  await expect(page.locator('.sifter-hidden')).toHaveCount(0);
});
