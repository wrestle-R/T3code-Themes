// Captures each theme's studio preview as public/previews/<slug>.webp for the
// collection carousel. Run against a running app:
//   node scripts/capture-previews.mjs http://localhost:3000 [slug ...]
// Themes without a capture fall back to a generated card (/api/theme-card/<slug>).
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [site = 'http://localhost:3000', ...only] = process.argv.slice(2);
const themesSource = await readFile(join(root, 'app/themes.js'), 'utf8');
const builtIn = JSON.parse(/galleryOrder = (\[[^\]]+\])/.exec(themesSource)[1].replace(/'/g, '"'));
const community = (await readdir(join(root, 'community'))).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
const slugs = only.length ? only : [...builtIn, ...community];
const out = join(root, 'public/previews');
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  for (const slug of slugs) {
    await page.goto(new URL('/' + slug, site).href, { waitUntil: 'networkidle' });
    await page.locator('.preview[aria-busy=false]').waitFor();
    await page.getByRole('button', { name: 'Full preview' }).click();
    await page.waitForTimeout(4000);
    const png = await page.locator('.studio-viewport').screenshot();
    const webp = execFileSync('python3', ['-c', `
import sys, io
from PIL import Image
image = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')
image.thumbnail((1280, 1280))
buffer = io.BytesIO()
image.save(buffer, 'WEBP', quality=84, method=6)
sys.stdout.buffer.write(buffer.getvalue())
`], { input: png, maxBuffer: 1 << 26 });
    await writeFile(join(out, slug + '.webp'), webp);
    console.log(slug, Math.round(webp.length / 1024) + ' KB');
  }
} finally {
  await browser.close();
}
