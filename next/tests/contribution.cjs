const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { chromium } = require('playwright');
const { site, waitForApp } = require('./test-server.cjs');

async function readDownload(page, action, filename) {
  const pending = page.waitForEvent('download');
  await action.click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), filename);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

// The gallery shows one theme at a time under its carousel; searching brings a theme to the front.
async function showTheme(page, name, query = name) {
  await page.getByRole('searchbox', { name: 'Search themes' }).fill(query);
  const card = page.getByRole('article', { name, exact: true });
  await card.waitFor();
  return card;
}

async function main() {
  const slug = process.env.CONTRIBUTION_SLUG;
  assert.match(slug || '', /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  const { theme, tags } = JSON.parse(await readFile('community/' + slug + '.json', 'utf8'));
  const expected = { ...theme, css: theme.css || '' };
  await waitForApp();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(site);
    const card = await showTheme(page, theme.name);
    // Exercise the generated fallback even when a captured gallery preview exists.
    const imageResponse = await page.request.get(site + '/api/theme-card/' + slug);
    assert.equal(imageResponse.status(), 200, 'generated preview must render');
    assert.match(imageResponse.headers()['content-type'], /image\/png/);
    assert.equal(await card.locator('h2[id="' + slug + '-title"]').count(), 1);
    for (const tag of tags) await card.getByRole('button', { name: tag, exact: true }).waitFor();
    assert.deepEqual(await readDownload(page, card.getByRole('link', { name: 'Download ' + theme.name + ' JSON' }), slug + '.json'), expected);
    await card.getByRole('link', { name: theme.name, exact: true }).click();
    await page.waitForURL('**/' + slug);
    await page.locator('.preview[aria-busy=false]').waitFor();
    assert.deepEqual(await readDownload(page, page.getByRole('button', { name: 'Download JSON' }), slug + '.json'), expected);
    if (theme.variants?.light) {
      await page.keyboard.press('Escape');
      await page.getByRole('radio', { name: 'Light', exact: true }).check();
      const frame = page.frameLocator('.studio-viewport iframe');
      assert.equal(await frame.locator('html').evaluate(el => el.classList.contains('dark')), false);
      if (theme.variants.light.canvas) {
        assert.equal(await frame.locator('.demo').evaluate(el => getComputedStyle(el).getPropertyValue('--background').trim()), theme.variants.light.canvas);
      }
      await page.getByRole('radio', { name: 'Dark', exact: true }).check();
      assert.equal(await frame.locator('html').evaluate(el => el.classList.contains('dark')), true);
    }
    console.log('Contributed theme appeared in the gallery and downloaded valid JSON from both entry points.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
