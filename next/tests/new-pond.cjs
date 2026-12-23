const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const { site, waitForApp } = require('./test-server.cjs');

async function testPond(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, hasTouch: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(site + '/new-koi-pond', { waitUntil: 'domcontentloaded' });
    const frame = page.frameLocator('.studio-viewport iframe');
    const canvas = page.locator('canvas[data-pond-live]');
    await canvas.waitFor({ timeout: 7000 });
    const water = frame.locator('.demo');
    const surface = await water.evaluate(el => {
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.backgroundSize, getComputedStyle(el, '::before').content];
    });
    assert.equal(await canvas.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(16, 16, 16)');
    assert.deepEqual(surface, ['rgba(0, 0, 0, 0)', '24px 24px', 'none']);
    // Sample the rendered water, including the gold crumbs. No simulation hooks.
    const pixels = async () => canvas.evaluate(el => {
      const { data } = el.getContext('2d').getImageData(0, 0, el.width, el.height);
      let gold = 0, body = 0, x = 0, y = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 150) continue;
        if (data[i] > 240 && data[i + 1] > 190 && data[i + 1] < 215 && data[i + 2] < 145) gold++;
        else { body++; x += (i / 4) % el.width; y += Math.floor(i / 4 / el.width); }
      }
      return { body, gold, x: x / body, y: y / body };
    });
    async function until(predicate, timeout = 4500) {
      const end = Date.now() + timeout;
      let sample;
      do {
        sample = await pixels();
        if (predicate(sample)) return sample;
        await page.waitForTimeout(35);
      } while (Date.now() < end);
      assert.fail('Unexpected pond pixels ' + JSON.stringify(sample));
    }
    const start = await until(p => p.body > 300);
    // A sandboxed frame can hide a correctly painted canvas. Check the
    // composited screenshot too, away from the heading and composer.
    for (const mode of ['Light', 'Dark']) {
      await page.getByRole('radio', { name: mode, exact: true }).check();
      const screenshot = await water.screenshot();
      const visible = await page.evaluate(async ({ src, mode }) => {
        const bitmap = await createImageBitmap(await (await fetch(src)).blob());
        const sample = document.createElement('canvas');
        sample.width = Math.round(bitmap.width * .24);
        sample.height = Math.round(bitmap.height * .37);
        const ctx = sample.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
        return pixels.filter((v, i) => i % 4 === 0 && (mode === 'Dark' ? v > 100 : v < 195)).length;
      }, { src: 'data:image/png;base64,' + screenshot.toString('base64'), mode });
      assert.ok(visible > 50, 'the koi must be visible in ' + mode + ' mode');
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const target = { x: Math.round(start.x + 95), y: Math.round(start.y - 38) };
    await water.tap({ position: target });
    await until(p => p.gold > 8, 1000);
    const bite = await until(p => p.gold === 0 && Math.hypot(p.x - target.x, p.y - target.y) < 72);
    assert.ok(bite.x > start.x + 20);
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    const add = page.getByRole('button', { name: 'Add Claude subagent' });
    for (let i = 0; i < 7; i++) await add.click();
    await frame.getByRole('button', { name: '7 subagents', exact: true }).waitFor();
    await until(p => p.body > 2 * start.body);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);
    const still = await pixels();
    await water.click({ position: { x: 60, y: 45 } });
    await page.waitForTimeout(200);
    assert.deepEqual(await pixels(), still);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'pond, tap, feeding, seven agents and reduced motion passed');
  } finally {
    await browser.close();
  }
}

(async () => {
  await waitForApp();
  for (const engine of [chromium, firefox]) await testPond(engine);
})().catch(error => { console.error(error); process.exitCode = 1; });
