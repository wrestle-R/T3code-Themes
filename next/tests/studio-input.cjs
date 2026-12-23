const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const { site, waitForApp } = require('./test-server.cjs');

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, hasTouch: true });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(site + '/new-koi-pond', { waitUntil: 'domcontentloaded' });
    const frame = page.frameLocator('.studio-viewport iframe');
    await page.locator('.preview[aria-busy=false] canvas[data-pond-live]').waitFor();
    const trigger = frame.locator('.composer-picker');
    const input = frame.getByRole('textbox', { name: 'Message' });
    const send = frame.getByRole('button', { name: 'Send message' });
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    const side = page.getByRole('button', { name: 'Main thread model' });
    await side.click();
    const search = page.getByRole('combobox', { name: 'Search models' });
    await search.fill('sonnet');
    await search.press('Enter');
    assert.match(await trigger.innerText(), /Claude Sonnet 5.6/);
    await trigger.click();
    await frame.getByRole('button', { name: 'OpenAI', exact: true }).click();
    const composerSearch = frame.getByRole('combobox', { name: 'Search models' });
    await composerSearch.press('ArrowDown');
    await composerSearch.press('Enter');
    assert.match(await side.innerText(), /GPT-6.2 Sol/);
    await side.click();
    await page.locator('.model-effort').getByRole('button', { name: 'Medium' }).click();
    assert.match(await trigger.innerText(), /Medium/);
    await input.fill('   ');
    assert.ok(await send.isDisabled());
    await input.fill('<b>build a pond</b>');
    await input.press('Shift+Enter');
    await input.pressSequentially('please');
    assert.match(await input.inputValue(), /\nplease$/);
    await input.press('Enter');
    const replies = frame.locator('.studio-chat [data-message-role="assistant"]');
    await replies.first().waitFor();
    assert.match(await replies.first().textContent(), /budget on fish food :\(/);
    assert.equal(await frame.locator('.studio-chat b').count(), 0);
    assert.equal(await input.inputValue(), '');
    if (process.env.STUDIO_PROOF) await page.locator('.studio-viewport').screenshot({ path: process.env.STUDIO_PROOF + '/chat.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await trigger.tap();
    const panel = frame.getByRole('dialog', { name: 'Select model' });
    assert.ok(await panel.evaluate(el => {
      const rect = el.getBoundingClientRect(), view = el.ownerDocument.defaultView;
      return rect.top >= 0 && rect.left >= 0 && rect.right <= view.innerWidth && rect.bottom <= view.innerHeight;
    }));
    await composerSearch.press('Escape');
    await input.fill('one more');
    await send.tap();
    await replies.nth(1).waitFor();
    const rect = await replies.nth(1).boundingBox();
    assert.ok(rect.y + rect.height <= (await input.boundingBox()).y);
    if (process.env.STUDIO_PROOF) await page.locator('.studio-viewport').screenshot({ path: process.env.STUDIO_PROOF + '/chat-mobile.png' });
    await page.setViewportSize({ width: 1440, height: 940 });
    await frame.locator('.preview-new-thread').click();
    assert.equal(await replies.count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'picker sync, keyboard, touch, chat and reset passed');
  } finally {
    await browser.close();
  }
}
(async () => {
  await waitForApp();
  for (const engine of [chromium, firefox]) await check(engine);
})().catch(error => { console.error(error); process.exitCode = 1; });
