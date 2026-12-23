const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { encode } = require('next-auth/jwt');
const { chromium, firefox } = require('playwright');
const { site, waitForApp } = require('./test-server.cjs');

// The studio's selects are glide selects: open by label, then pick an option by value.
async function choose(page, label, value) {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.locator(`[role="listbox"][aria-label="${label}"] [data-value="${value}"]`).click();
}

async function signInAsTestUser(page, githubId = '900000001', canSubmit = false) {
  const secret = process.env.NEXTAUTH_SECRET;
  assert.ok(secret, 'Set the local test auth environment described in CONTRIBUTING.md.');
  const secure = new URL(site).protocol === 'https:';
  await page.context().addCookies([{
    name: (secure ? '__Secure-' : '') + 'next-auth.session-token',
    value: await encode({ secret, token: {
      githubId, ...(canSubmit && { submissionToken: 'test-public-repo-token', submissionExpires: Date.now() + 60_000 }),
    } }),
    url: site,
    httpOnly: true,
    secure,
  }]);
}

// The gallery shows one theme at a time under its carousel; searching brings a theme to the front.
async function showTheme(page, name, query = name) {
  await page.getByRole('searchbox', { name: 'Search themes' }).fill(query);
  const card = page.getByRole('article', { name, exact: true });
  await card.waitFor();
  return card;
}

async function main() {
  await waitForApp();
  const browser = process.env.THEME_TEST_BROWSER === 'firefox'
    ? await firefox.launch()
    : await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const fallbackPage = await browser.newPage();
    const fallbackErrors = [];
    fallbackPage.on('pageerror', error => fallbackErrors.push(error.message));
    await fallbackPage.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
      };
    });
    let loadScripts;
    const scriptsReady = new Promise(resolve => { loadScripts = resolve; });
    await fallbackPage.route('**/_next/static/**/*.js', async route => {
      await scriptsReady;
      await route.continue();
    });
    await fallbackPage.goto(site, { waitUntil: 'commit' });
    const fallbackSearch = fallbackPage.getByRole('searchbox', { name: 'Search themes' });
    try {
      await fallbackSearch.fill('Minecraft');
    } finally {
      loadScripts();
    }
    await fallbackPage.getByRole('article', { name: 'Minecraft', exact: true }).waitFor();
    await fallbackSearch.clear();
    const gallery = fallbackPage.locator('#themes');
    await gallery.getByRole('button', { name: /^Sign in with GitHub to like / }).and(fallbackPage.locator('button:enabled')).waitFor();
    const selected = gallery.getByRole('article').getByRole('heading');
    const firstTheme = await selected.textContent();
    await gallery.getByRole('button', { name: 'Next theme', exact: true }).click();
    assert.notEqual(await selected.textContent(), firstTheme);
    await gallery.getByRole('button', { name: 'Previous theme', exact: true }).click();
    assert.equal(await selected.textContent(), firstTheme);
    await showTheme(fallbackPage, 'Minecraft');
    const fallbackCard = fallbackPage.getByRole('button').filter({ has: fallbackPage.getByRole('img', { name: 'Minecraft theme preview', exact: true }) });
    await fallbackCard.click();
    await fallbackPage.waitForURL(new URL('/minecraft', site).href);
    assert.deepEqual(fallbackErrors, [], 'The gallery works without WebGL');
    await fallbackPage.close();

    const rankingPage = await browser.newPage({ reducedMotion: 'reduce' });
    await rankingPage.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...args);
      };
    });
    await signInAsTestUser(rankingPage, '900000005');
    await rankingPage.route('**/api/theme-stats', async route => {
      const response = await route.fetch();
      const stats = await response.json();
      const saved = route.request().method() === 'POST';
      stats['koi-pond'] = { likes: 100, downloads: 1, liked: false };
      stats['nightfall-christmas'] = { likes: 10, downloads: 1, liked: !saved };
      stats['minecraft'] = { likes: saved ? 10 : 11, downloads: 1, liked: !saved };
      await route.fulfill({ response, json: stats });
    });
    await rankingPage.goto(site);
    await rankingPage.getByRole('button', { name: 'Like Koi pond', exact: true }).getByText('100', { exact: true }).waitFor();
    await rankingPage.getByRole('img', { name: 'Minecraft theme preview', exact: true }).locator('..').focus();
    const rankedLike = rankingPage.getByRole('button', { name: 'Like Minecraft', exact: true });
    await rankedLike.and(rankingPage.locator('[aria-pressed="true"]')).waitFor();
    const rankChange = rankingPage.waitForResponse(response =>
      response.url().endsWith('/api/theme-stats') && response.request().method() === 'POST');
    let navigated = false;
    rankingPage.on('framenavigated', frame => { if (frame === rankingPage.mainFrame()) navigated = true; });
    await rankedLike.click();
    assert.ok((await rankChange).ok());
    await rankedLike.and(rankingPage.locator('[aria-pressed="false"]:not([aria-disabled="true"])')).waitFor({ timeout: 2000 });
    assert.equal(navigated, false, 'Voting must leave the gallery page in place');
    await rankingPage.close();

    const page = await browser.newPage();
    // Reproduce the production report where an iframe stylesheet failed to load.
    await page.route('**/preview.css', route => route.abort());
    await page.goto(new URL('/submit', site).href);
    // On desktop the submit page fits one screen, like the studio, so the footer steps aside.
    // The header measures itself after load, so wait for the layout to settle.
    await page.waitForFunction(() => document.documentElement.scrollHeight <= innerHeight, null, { timeout: 5000 }).catch(() => {});
    const layout = await page.evaluate(() => ({
      top: document.querySelector('.site-header').getBoundingClientRect().top,
      fits: document.documentElement.scrollHeight <= innerHeight,
      footer: getComputedStyle(document.querySelector('.site-footer')).display,
    }));
    assert.deepEqual(layout, { top: 0, fits: true, footer: 'none' });
    await page.goto(site);
    const statsURL = new URL('/api/theme-stats', site);
    const statsResponse = await page.request.get(statsURL.href);
    assert.equal(statsResponse.headers()['cache-control'], 'private, no-store');
    assert.equal(statsResponse.headers()['x-content-type-options'], 'nosniff');
    assert.match(statsResponse.headers()['content-security-policy'], /frame-ancestors 'none'/);
    assert.ok(!('minecraft-retro' in await statsResponse.json()));
    for (const path of ['/minecraft-retro', '/blockworks', '/downloads/blockworks.json', '/api/theme-download/minecraft-retro']) {
      assert.equal((await page.request.get(new URL(path, site).href)).status(), 404, path);
    }
    const wrongType = await page.request.post(statsURL.href, {
      headers: { Origin: statsURL.origin, 'Content-Type': 'text/plain' },
      data: 'Theme statistics API request',
    });
    assert.equal(wrongType.status(), 415);
    const tooLarge = await page.request.post(statsURL.href, {
      headers: { Origin: statsURL.origin },
      data: { slug: 'x'.repeat(1024), liked: true },
    });
    assert.equal(tooLarge.status(), 413);
    const rejected = await page.request.post(statsURL.href, {
      headers: { Origin: statsURL.origin, Cookie: 'theme-visitor=00000000-0000-4000-8000-000000000000' },
      data: { slug: 'minecraft', liked: true, githubId: '900000001' },
    });
    assert.equal(rejected.status(), 401);
    const signIn = page.getByRole('button', { name: 'Sign in with GitHub', exact: true });
    await signIn.waitFor();
    await page.route('https://github.com/login/oauth/authorize?**', route => route.fulfill({ body: 'GitHub OAuth screen' }));
    const authorization = page.waitForRequest(request => request.url().startsWith('https://github.com/login/oauth/authorize?'));
    await signIn.click();
    const authorizeURL = new URL((await authorization).url());
    assert.equal(authorizeURL.searchParams.get('redirect_uri'), new URL('/api/auth/callback/github', site).href);
    assert.equal(authorizeURL.searchParams.get('scope'), 'read:user');
    assert.equal(authorizeURL.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(authorizeURL.searchParams.get('state'));
    await page.waitForURL(authorizeURL.href);
    await signInAsTestUser(page);
    await page.goto(site);
    assert.equal(await page.getByRole('article', { name: 'Dark texture' }).count(), 0);
    const footer = page.getByRole('contentinfo');
    assert.equal(await footer.getByRole('link', { name: 'russel', exact: true }).getAttribute('href'), 'https://russel.is-a.dev');
    assert.equal(await footer.getByRole('link', { name: "romeiro's", exact: true }).getAttribute('href'), 'https://romeiro.dev');
    assert.equal(await page.getByRole('heading', { name: 'Margin Notes' }).count(), 0);
    const minecraft = await showTheme(page, 'Minecraft', 'Deepslate');
    assert.ok(await minecraft.getByRole('link', { name: 'Hike-12' }).isVisible());
    const koi = await showTheme(page, 'Koi pond');
    assert.equal(await koi.getByRole('link', { name: 'Russel', exact: true }).getAttribute('href'), 'https://github.com/wrestle-R');
    await showTheme(page, 'Minecraft');
    const like = minecraft.getByRole('button', { name: 'Like Minecraft' });
    await minecraft.locator('button[aria-label="Like Minecraft"]:enabled').waitFor();
    const startingLikes = (await like.textContent()).trim();
    const statsPath = '**/api/theme-stats';
    for (const [status, message] of [
      [503, 'Could not save your like.'],
      [429, 'Too many like changes.'],
    ]) {
      let finishLike;
      const likeRequest = new Promise(resolve => { finishLike = resolve; });
      await page.route(statsPath, async route => {
        await likeRequest;
        await route.fulfill({ status });
      }, { times: 1 });
      await like.click();
      assert.equal(await like.getAttribute('aria-pressed'), 'true');
      assert.equal((await like.textContent()).trim(), String(Number(startingLikes) + 1));
      finishLike();
      await page.getByRole('status').filter({ hasText: message }).waitFor();
      assert.equal(await like.getAttribute('aria-pressed'), 'false');
      assert.equal((await like.textContent()).trim(), startingLikes);
    }

    const savedLike = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/theme-stats'));
    await like.click();
    assert.ok((await savedLike).ok());
    assert.equal(await like.getAttribute('aria-pressed'), 'true');
    await page.reload();
    await showTheme(page, 'Minecraft');
    await minecraft.getByRole('button', { name: 'Like Minecraft', pressed: true }).waitFor();
    const otherVisitor = await browser.newPage();
    await otherVisitor.goto(site);
    await showTheme(otherVisitor, 'Minecraft');
    const otherLike = otherVisitor.getByRole('button', { name: 'Sign in with GitHub to like Minecraft', exact: true });
    await minecraft.locator('button[aria-label="Like Minecraft"]:enabled[aria-pressed="true"]').waitFor();
    await otherLike.and(otherVisitor.locator('button:enabled')).waitFor();
    assert.equal((await otherLike.textContent()).trim(), String(Number(startingLikes) + 1));
    await otherVisitor.route('https://github.com/login/oauth/authorize?**', route => route.fulfill({ body: 'GitHub OAuth screen' }));
    const gallerySignIn = otherVisitor.waitForRequest(request => request.url().endsWith('/api/auth/signin/github') && request.method() === 'POST');
    await otherLike.click();
    const callbackUrl = new URLSearchParams((await gallerySignIn).postData()).get('callbackUrl');
    assert.equal(callbackUrl, '/?theme=minecraft#themes');
    await otherVisitor.waitForURL('https://github.com/login/oauth/authorize?**');
    await signInAsTestUser(otherVisitor);
    await otherVisitor.goto(new URL(callbackUrl, site).href);
    await otherVisitor.getByRole('button', { name: 'Like Minecraft', pressed: true }).waitFor();
    await otherVisitor.close();
    const savedUnlike = page.waitForResponse(response => response.request().method() === 'POST' && response.url() === statsURL.href);
    await like.click();
    assert.ok((await savedUnlike).ok());
    await minecraft.getByRole('button', { name: 'Like Minecraft', pressed: false }).waitFor();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await signIn.waitFor();
    assert.equal(await page.getByRole('navigation').getByRole('link', { name: 'My themes' }).count(), 0);
    await page.getByRole('searchbox', { name: 'Search themes' }).fill('minecraft');
    assert.match(await page.getByRole('article').getByRole('heading').textContent(), /^Minecraft/);
    await page.getByRole('group', { name: 'Filter by tag' }).getByRole('button', { name: 'Pixel art', exact: true }).click();
    await page.getByRole('article', { name: 'Minecraft', exact: true }).waitFor();

    const download = minecraft.getByRole('link', { name: 'Download Minecraft JSON' });
    const before = Number(await download.locator('.download-count').textContent());
    const head = await page.request.head(new URL('/api/theme-download/minecraft', site).href);
    assert.ok(head.ok());
    assert.match(head.headers()['content-disposition'], /minecraft\.json/);
    assert.equal((await head.body()).length, 0);
    const afterHead = await (await page.request.get(statsURL.href)).json();
    assert.equal(afterHead['minecraft'].downloads, before);
    const pending = page.waitForEvent('download');
    await download.click();
    const file = await pending;
    const downloaded = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(downloaded.name, 'Minecraft');
    await download.getByText(String(before + 1), { exact: true }).waitFor();

    await page.goto(new URL('/koi-pond', site).href);
    const frame = page.frameLocator('.studio-viewport iframe');
    await frame.getByRole('heading', { name: 'What should we build?' }).waitFor();
    const editorWidth = (await page.locator('.studio-viewport').boundingBox()).width;
    const sidebar = frame.getByRole('complementary', { name: 'Sample sidebar' });
    const originalSidebar = await sidebar.evaluate(el => getComputedStyle(el).backgroundColor);
    await page.getByRole('searchbox', { name: 'Find a color' }).fill('sidebar background');
    await page.getByLabel('Sidebar background hex', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Main text hex', { exact: true }).count(), 0);
    await page.getByRole('searchbox', { name: 'Find a color' }).clear();
    await page.getByText('Sidebar', { exact: true }).click();
    await page.getByRole('button', { name: 'Fish', exact: true }).click();
    await page.getByRole('slider', { name: 'Claude lap time' }).waitFor();
    assert.equal(await page.getByRole('searchbox', { name: 'Find a color' }).isVisible(), false);
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    await page.getByRole('button', { name: 'Add Claude subagent' }).click();
    await frame.getByRole('button', { name: '1 subagent' }).waitFor();
    await page.getByRole('button', { name: 'Colors', exact: true }).click();
    await choose(page, 'Preview thread', 'review');
    await frame.getByText('Review the changes on this branch before I open the PR.').waitFor();
    await page.getByLabel('Sidebar background hex', { exact: true }).fill('#345678');
    await page.getByLabel('Main text hex', { exact: true }).fill('#facade');
    assert.equal(await frame.getByRole('complementary', { name: 'Sample sidebar' }).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(52, 86, 120)');
    assert.equal(await frame.locator('.preview-messages').evaluate(el => getComputedStyle(el).color), 'rgb(250, 202, 222)');
    await page.getByRole('radio', { name: 'Light', exact: true }).check();
    await page.getByLabel('Sidebar background hex', { exact: true }).fill('#fedcba');
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON' }).click();
    const bytes = await readFile(await (await exported).path());
    await page.locator('#install:popover-open').waitFor();
    await page.keyboard.press('Escape');
    const json = JSON.parse(bytes);
    assert.equal(json.variants.dark.sidebar, '#345678');
    assert.equal(json.variants.dark.text, '#facade');
    assert.equal(json.variants.light.sidebar, '#fedcba');
    await page.getByRole('button', { name: 'Reset' }).click();
    assert.equal(await page.getByRole('button', { name: 'Import JSON', exact: true }).count(), 0);
    assert.equal(await sidebar.evaluate(el => getComputedStyle(el).backgroundColor), originalSidebar);

    // Full preview covers the window; Esc brings the editor back.
    await page.getByRole('button', { name: 'Full preview', exact: true }).click();
    await page.locator('[data-immersive]').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    // Native fullscreen can resize the browser beyond Playwright's configured viewport.
    await page.waitForFunction(() => (
      document.querySelector('[data-immersive] .studio-viewport')?.getBoundingClientRect().width === window.innerWidth
    ), null, { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.locator('[data-immersive]').waitFor({ state: 'detached' });
    // Leaving browser fullscreen resizes the window, so wait for the editor layout to come back.
    await page.waitForFunction(width => Math.round(document.querySelector('.studio-viewport').getBoundingClientRect().width) === Math.round(width), editorWidth, { timeout: 5000 });
    const legacyAccounts = [
      ['143933715', 'Virar Fast'],
      ['160257872', 'Minecraft'],
      ['107079652', 'Minecraft'],
    ];
    for (const [id, title] of legacyAccounts) {
      const authorPage = await browser.newPage();
      await signInAsTestUser(authorPage, id);
      await authorPage.goto(site);
      await authorPage.getByRole('navigation').getByRole('link', { name: 'My themes' }).click();
      await authorPage.getByRole('heading', { name: 'My themes', exact: true }).waitFor();
      await authorPage.getByRole('heading', { name: title, exact: true }).waitFor();
      assert.equal(await authorPage.getByRole('article').count(), 1);
      await authorPage.close();
    }
    await signInAsTestUser(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Submit' }).click();
    const theme = JSON.stringify({ version: 1, id: 'plum-workspace', name: 'Plum workspace', appearance: 'dark', canvas: '#19151c', accent: '#dbacf6' });
    const themeJSON = page.getByRole('textbox', { name: 'Theme JSON' });
    const submit = page.getByRole('button', { name: 'Validate and open pull request' });
    await themeJSON.fill('{');
    await page.getByLabel('Description').fill('A plum theme with a quieter sidebar.');
    await page.getByLabel('Tags', { exact: true }).fill('Dark, Minimal');
    await submit.click();
    await page.getByRole('alert').getByText('The theme file is not valid JSON.').waitFor();
    await themeJSON.fill(theme);
    await submit.click();
    await page.getByRole('button', { name: 'Authorize GitHub and submit' }).waitFor();
    await page.getByRole('button', { name: 'Upload file', exact: true }).click();
    assert.equal(await themeJSON.count(), 0);
    await submit.click();
    await page.getByRole('alert').getByText('Choose or drop a JSON file.').waitFor();
    await page.getByLabel('Choose JSON file', { exact: true }).setInputFiles({
      name: 'plum-workspace.json', mimeType: 'application/json', buffer: Buffer.from(theme),
    });
    await page.getByLabel('Tags', { exact: true }).fill('Dark, Dark');
    await submit.click();
    await page.getByRole('alert').getByText('Supply 1–5 unique tags', { exact: false }).waitFor();
    await page.getByLabel('Tags', { exact: true }).fill('Dark, Minimal');
    await submit.click();
    const authorize = page.getByRole('button', { name: 'Authorize GitHub and submit' });
    await authorize.waitFor();
    await page.route('https://github.com/login/oauth/authorize?**', async route => {
      await signInAsTestUser(page, '900000001', true);
      await route.fulfill({ status: 302, headers: { location: new URL('/submit', site).href } });
    });
    const submitPath = '**/api/theme-submissions';
    const pullRequest = 'https://github.com/wrestle-R/T3code-Themes/pull/123';
    await page.route(submitPath, route => route.fulfill({ status: 201, json: { pullRequest } }));
    await page.route(submitPath, route => route.fulfill({ status: 202, json: { error: 'Fork is preparing.' } }), { times: 1 });
    const consent = page.waitForRequest(request => request.url().startsWith('https://github.com/login/oauth/authorize?'));
    const submission = page.waitForRequest(request => request.url().endsWith('/api/theme-submissions'));
    await authorize.click();
    assert.equal(new URL((await consent).url()).searchParams.get('scope'), 'read:user public_repo');
    assert.deepEqual((await submission).postDataJSON(), {
      source: theme, tags: ['Dark', 'Minimal'], description: 'A plum theme with a quieter sidebar.', website: '',
    });
    assert.equal(await themeJSON.count(), 0);
    await page.getByRole('status').getByText('plum-workspace.json').waitFor();
    assert.equal(await page.getByRole('link', { name: 'View pull request' }).getAttribute('href'), pullRequest);

    const studios = ['/koi-pond', '/dark-texture', '/nightfall-christmas', '/minecraft'];
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/', ...studios, '/submit', '/my-themes']) {
        await page.goto(new URL(path, site).href);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' at ' + width + 'px');
        if (path === '/') {
          for (const iframe of await page.locator('.theme iframe').all()) {
            const composer = iframe.contentFrame().locator('.preview-composer');
            assert.equal(await composer.evaluate(el => getComputedStyle(el).display), 'grid');
          }
        }
        if (!studios.includes(path)) continue;
        const preview = page.frameLocator('.studio-viewport iframe');
        await preview.getByRole('heading', { name: 'What should we build?' }).waitFor();
        const shell = preview.locator('.preview-shell');
        assert.equal(await shell.evaluate(el => getComputedStyle(el).display), 'grid', path);
        assert.match(await shell.evaluate(el => getComputedStyle(el).fontFamily), /system-ui/);
        await choose(page, 'Preview thread', 'review');
        await preview.getByText('Review the changes on this branch before I open the PR.').waitFor();
        if (path === '/koi-pond') {
          await page.getByRole('button', { name: 'Agents', exact: true }).click();
          await page.getByRole('button', { name: 'Add Gemini subagent' }).click();
          const working = preview.getByRole('button', { name: '1 subagent' });
          assert.ok(await working.evaluate(el => {
            const badge = el.getBoundingClientRect();
            const timeline = el.ownerDocument.querySelector('.preview-messages').getBoundingClientRect();
            const composer = el.ownerDocument.querySelector('.composer').getBoundingClientRect();
            return badge.top >= timeline.top && badge.bottom <= composer.top;
          }), 'Koi agent status sits in the conversation, above the composer, at ' + width + 'px');
        }
        await page.getByRole('radio', { name: 'Light', exact: true }).check();
        await preview.locator('html:not(.dark)').waitFor({ state: 'attached' });
        await page.getByRole('radio', { name: 'Dark', exact: true }).check();
        await preview.locator('html.dark').waitFor({ state: 'attached' });
      }
    }
    console.log('Community gallery, shared local counts, preview palettes, JSON export, and submission checks passed.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
