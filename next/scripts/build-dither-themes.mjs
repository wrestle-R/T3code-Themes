// Builds the ASCII and dither community themes (ascii-reef, ascii-night,
// dither-jellies). Each creature is drawn as ASCII glyphs into a sprite
// sheet in headless Chromium. The theme CSS uses the sheet as a mask, so
// one sheet can be tinted per provider, and animates it with keyframes.
// The creature shapes come from the gutter scenes on romeiro.dev.
//
//   node scripts/build-dither-themes.mjs
import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const author = { name: 'Romeiro Fernandes', github: 'romeirofernandes', website: 'https://romeiro.dev' };

/* ------------------------------------------------------------------ */
/* Sprite rendering (runs in the browser)                              */
/* ------------------------------------------------------------------ */

function renderSprites() {
  const RAMP = '.:-=+*xX#%@';
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const hash = (a, b) => { const v = Math.sin(a * 91.17 + b * 47.43) * 31871.23; return v - Math.floor(v); };
  const ramp = (tone, cx, cy, jitter = 1.2) => RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(tone * (RAMP.length - 1) + (hash(cx, cy) - 0.5) * jitter)))];

  function koiShape(p, av) {
    if (p < 0.24) {
      if (p < 0.06 && av < 0.025) return 0;
      return av < 0.016 + (0.24 - p) * 0.55 ? 0.3 : 0;
    }
    const w = 0.13 * Math.pow(Math.sin((Math.PI * (p - 0.2)) / 0.8), 0.6);
    if (av < w) return 0.45 + 0.55 * (1 - av / w);
    if (p > 0.6 && p < 0.74 && av < w + (0.07 * (0.74 - p)) / 0.14) return 0.3;
    return 0;
  }
  function sharkShape(p, av) {
    if (p < 0.15) {
      if (av < 0.012) return 0.42;
      const lobe = (0.15 - p) * 1.0;
      return av < lobe && av > lobe * 0.45 ? 0.34 : 0;
    }
    const w = 0.09 * Math.pow(Math.sin((Math.PI * (p - 0.1)) / 0.9), 0.75);
    if (av < w) return 0.42 + 0.58 * (1 - av / w);
    if (p > 0.48 && p < 0.7 && av < w + (0.17 * (0.7 - p)) / 0.22 && av < w + (p - 0.46) * 2) return 0.34;
    return 0;
  }

  // A swimmer seen from above, facing right, its tail beating with `phase`.
  function swimmer(cols, rows, len, shape, phase, eye) {
    const grid = [];
    const x0 = cols / 2;
    const y0 = rows / 2;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const u = (cx + 0.5 - x0) / len;
        if (u < -0.5 || u > 0.5) continue;
        const p = u + 0.5;
        const tail = 1 - p;
        const bend = 0.09 * tail * tail * Math.sin(6.5 * tail - phase);
        const v = (cy + 0.5 - y0) / len - bend;
        const tone = shape(p, Math.abs(v));
        if (!tone) continue;
        grid.push([cx, cy, ramp(0.45 + tone * 0.55, cx, cy)]);
      }
    }
    if (eye) {
      const ex = Math.floor(x0 + (eye[0] - 0.5) * len);
      for (const side of eye[1] ? [-1, 1] : [-1]) {
        const ey = Math.floor(y0 + side * eye[2] * len);
        const at = grid.findIndex(([cx, cy]) => cx === ex && cy === ey);
        if (at >= 0) grid[at][2] = 'o';
      }
    }
    return grid;
  }

  function jelly(cols, rows, phase) {
    const grid = [];
    const squeeze = Math.sin(phase);
    const r = 5;
    const jx = cols / 2;
    const jy = 5.5;
    const rx = r * (1 + squeeze * 0.14);
    const ry = r * 0.85 * (1 - squeeze * 0.12);
    for (let cy = Math.floor(jy - ry); cy <= jy + 0.5; cy++) {
      for (let cx = Math.floor(jx - rx - 1); cx <= jx + rx + 1; cx++) {
        const nx = (cx + 0.5 - jx) / rx;
        const ny = (cy + 0.5 - jy) / ry;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        grid.push([cx, cy, d > 0.72 ? (nx < -0.3 ? '(' : nx > 0.3 ? ')' : '-') : ramp(1 - d * 0.8, cx, cy)]);
      }
    }
    const base = Math.round(jy + 1);
    for (let cx = Math.floor(jx - rx); cx <= jx + rx; cx++) grid.push([cx, base, '~']);
    const tail = rows - base - 2;
    for (const a of [-1, 1]) {
      for (let k = 0; k < tail * 0.7; k++) {
        const sway = Math.sin(k * 0.45 - phase + a) * (0.4 + k * 0.08);
        grid.push([Math.round(jx + a * 0.8 + sway - 0.5), base + 1 + k, ramp(0.8 - k / tail * 0.6, jx, k)]);
      }
    }
    for (let i = 0; i < 5; i++) {
      const ox = -rx + 0.5 + (i / 4) * (rx * 2 - 1);
      for (let k = 0; k < tail; k++) {
        const sway = Math.sin(k * 0.35 - phase * 1.1 + i) * (0.3 + k * 0.1);
        grid.push([Math.round(jx + ox + sway - 0.5), base + 1 + k, k % 3 === 0 ? ':' : '|']);
      }
    }
    return grid;
  }

  function school(cols, rows, phase) {
    const fish = [[2, 2], [10, 1], [6, 5], [15, 4], [1, 8], [11, 8], [19, 7]];
    const grid = [];
    fish.forEach(([x, y], i) => {
      const bob = Math.round(Math.sin(phase + i * 1.3) * 0.6);
      const flick = Math.sin(phase * 2 + i) > 0;
      [...(flick ? '><>' : '}<>')].forEach((char, k) => grid.push([x + k, y + bob, char]));
    });
    return grid;
  }

  function draw(frames, cols, rows, cell) {
    const canvas = document.createElement('canvas');
    canvas.width = cols * cell * frames.length;
    canvas.height = rows * cell;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${cell + 1}px Menlo, "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    frames.forEach((grid, f) => {
      for (const [cx, cy, char] of grid) {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
        ctx.fillText(char, f * cols * cell + cx * cell + cell / 2, cy * cell + cell / 2 + 0.5);
      }
    });
    return { url: canvas.toDataURL('image/png'), w: cols * cell, h: rows * cell, frames: frames.length };
  }

  const RAINBOW = ['#ff8a4c', '#ff7ab6', '#7aa7ff', '#7ee08a', '#ffd166', '#b79cff'];

  // Colored sprites: grid cells carry their own color, and an optional tile behind the glyph.
  function drawColor(frames, cols, rows, cell, vertical = false) {
    const canvas = document.createElement('canvas');
    canvas.width = cols * cell * (vertical ? 1 : frames.length);
    canvas.height = rows * cell * (vertical ? frames.length : 1);
    const ctx = canvas.getContext('2d');
    ctx.font = `700 ${cell + 1}px Menlo, "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    frames.forEach((grid, f) => {
      const ox = vertical ? 0 : f * cols * cell;
      const oy = vertical ? f * rows * cell : 0;
      for (const [cx, cy, char, color, tile] of grid) {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
        if (tile) { ctx.globalAlpha = 0.32; ctx.fillStyle = tile; ctx.fillRect(ox + cx * cell, oy + cy * cell, cell - 1, cell - 1); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.fillText(char, ox + cx * cell + cell / 2, oy + cy * cell + cell / 2 + 0.5);
      }
    });
    return { url: canvas.toDataURL('image/png'), w: cols * cell, h: rows * cell, frames: frames.length };
  }

  // A seamless meadow strip of daisies, tulips and sunflowers swaying in the wind (after the garden scene on romeiro.dev).
  function meadow(cols, rows, phase) {
    const grid = [];
    const ground = rows - 1;
    const C = { grass: '#5d9e55', grassHi: '#86c873', stem: '#5f9f57', leaf: '#7fcb6c', petal: '#f4f1e6', centre: '#ffd166', tulipA: '#ff7ab6', tulipB: '#ff8a4c', sun: '#ffd166', seeds: '#8a5524', bud: '#b79cff' };
    for (let c = 0; c < cols; c++) {
      const sway = Math.sin(phase + c * 0.6);
      grid.push([c, ground, sway > 0.3 ? '/' : sway < -0.3 ? '\\' : '|', C.grass]);
      if (hash(c, 2) < 0.55) grid.push([c, ground - 1, sway > 0 ? "'" : ',', C.grassHi]);
    }
    const flowers = [[3, 7, 0], [9, 5, 3], [14, 9, 2], [20, 6, 1], [26, 8, 0], [31, 4, 3], [36, 9, 1], [42, 6, 2], [48, 8, 0], [53, 5, 3], [58, 7, 1]];
    for (const [x, h, kind] of flowers) {
      const wind = Math.sin(phase + (x / cols) * Math.PI * 4) * 0.9;
      const bend = k => wind * Math.pow(k / h, 2) * 1.6;
      for (let k = 1; k <= h; k++) {
        const slope = bend(k) - bend(k - 1);
        grid.push([Math.round(x + bend(k)), ground - k, slope > 0.25 ? '/' : slope < -0.25 ? '\\' : '|', C.stem]);
      }
      const ly = ground - Math.round(h * 0.45);
      const lx = Math.round(x + bend(Math.round(h * 0.45)));
      grid.push([lx - 1, ly, '(', C.leaf], [lx + 1, ly - 1, ')', C.leaf]);
      const hx = Math.round(x + bend(h));
      const hy = ground - h - 1;
      if (kind === 0) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
          const d = Math.hypot(dx * 0.8, dy * 1.3);
          if (d > 1.9) continue;
          grid.push([hx + dx, hy - 1 + dy, d < 0.5 ? '@' : d > 1.2 ? 'o' : '*', d < 0.5 ? C.centre : C.petal]);
        }
      } else if (kind === 1) {
        const col = x % 2 ? C.tulipA : C.tulipB;
        grid.push([hx - 1, hy - 2, '\\', col], [hx, hy - 2, 'V', col], [hx + 1, hy - 2, '/', col], [hx - 1, hy - 1, '(', col], [hx, hy - 1, '|', col], [hx + 1, hy - 1, ')', col], [hx - 1, hy, '\\', col], [hx, hy, '_', col], [hx + 1, hy, '/', col]);
      } else if (kind === 2) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
          const d = Math.hypot(dx * 0.8, dy * 1.3);
          if (d > 1.95) continue;
          grid.push([hx + dx, hy - 1 + dy, d < 0.9 ? '#' : '*', d < 0.9 ? C.seeds : C.sun]);
        }
      } else {
        grid.push([hx, hy, 'o', C.bud]);
      }
    }
    return grid.map(([cx, cy, ch, col]) => [((cx % cols) + cols) % cols, cy, ch, col]);
  }

  // A butterfly seen from above; the wings close as `phase` turns.
  function butterfly(cols, rows, phase) {
    const grid = [];
    const span = 0.35 + 0.65 * Math.abs(Math.cos(phase));
    const cx = cols / 2, cy = rows / 2;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const dx = (x + 0.5 - cx) / span;
      const dy = y + 0.5 - cy;
      if (Math.abs(x + 0.5 - cx) < 0.6) { if (Math.abs(dy) < 3) grid.push([x, y, dy < -2 ? 'v' : '|']); continue; }
      const upper = Math.hypot((Math.abs(dx) - 3) / 3.2, (dy + 1.2) / 2.4);
      const lower = Math.hypot((Math.abs(dx) - 2.2) / 2.2, (dy - 1.6) / 1.6);
      const d = Math.min(upper, lower);
      if (d > 1) continue;
      grid.push([x, y, ramp(1 - d * 0.7, x, y)]);
    }
    return grid;
  }

  // A striped hot-air balloon (after the balloon scene on romeiro.dev); the burner flickers with `phase`.
  function balloonSprite(cols, rows, phase, colors) {
    const grid = [];
    const rx = 6, ry = 6.9, mx = cols / 2, my = ry + 1;
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const nx = (cx + 0.5 - mx) / rx, ny = (cy + 0.5 - my) / ry;
      const taper = ny > 0 ? 1 - ny * 0.45 : 1;
      if (nx * nx + ny * ny > 1 || Math.abs(nx) > taper) continue;
      const band = Math.floor((Math.asin(Math.max(-1, Math.min(1, nx / taper))) / Math.PI + 0.5) * 6);
      const shine = nx < -0.2 && nx > -0.55 && ny < -0.2 && ny > -0.7;
      const glyph = ny < -0.85 ? '^' : Math.abs(nx) > taper - 0.18 ? (nx < 0 ? '(' : ')') : '|';
      const color = band % 2 ? colors[0] : colors[1];
      grid.push([cx, cy, shine ? '.' : glyph, shine ? '#fff8f0' : color, shine ? '#fff8f0' : color]);
    }
    const neck = Math.round(my + ry * 0.95);
    const rope = '#c9a27a';
    grid.push([Math.round(mx - 2), neck, '\\', rope], [Math.round(mx + 1), neck, '/', rope], [Math.round(mx - 2), neck + 1, '\\', rope], [Math.round(mx + 1), neck + 1, '/', rope]);
    const flame = Math.sin(phase) > 0;
    grid.push([Math.floor(mx), neck + 1, flame ? '^' : '*', flame ? '#ffd166' : '#ff8a4c']);
    if (Math.cos(phase) > 0.3) grid.push([Math.floor(mx), neck, '*', '#ffb347']);
    for (let x = -1; x <= 1; x++) grid.push([Math.floor(mx) + x, neck + 2, '#', '#c0814f', '#8f5730'], [Math.floor(mx) + x, neck + 3, '=', '#c0814f', '#8f5730']);
    return grid;
  }

  function sunSprite(r, cell) {
    const grid = [];
    const size = r * 2 + 1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - r, y - r) / r;
      if (d > 1) continue;
      const color = y < r * 0.7 ? '#ffd166' : y < r * 1.2 ? '#ffb05c' : '#ff8a4c';
      grid.push([x, y, ramp(1 - d * 0.55, x, y, 0.6), color]);
    }
    return drawColor([grid], size, size, cell);
  }

  function hillsSprite(cols, rows, cell) {
    const grid = [];
    for (let x = 0; x < cols; x++) {
      const t = (x / cols) * Math.PI * 2;
      const top = rows * 0.35 + Math.sin(t * 2) * 1.6 + Math.sin(t * 5 + 1) * 0.8;
      for (let y = Math.max(0, Math.floor(top)); y < rows; y++) {
        const edge = y - top < 1;
        grid.push([x, y, edge ? (Math.sin(t * 2) > 0 ? '^' : '_') : '#%=+'[Math.floor(hash(x, y) * 4)], edge ? '#6b2f4a' : y > rows * 0.7 ? '#24112a' : '#341634']);
      }
    }
    return drawColor([grid], cols, rows, cell);
  }

  function cloudTile(size) {
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = Math.round(size * 0.55);
    const ctx = canvas.getContext('2d');
    ctx.font = '700 10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [[0.2, 0.3, 9], [0.62, 0.55, 12], [0.9, 0.2, 7]].forEach(([fx, fy, w], i) => {
      for (let cy = -2; cy <= 1; cy++) for (let cx = -w * 1.6; cx <= w * 1.6; cx++) {
        const d = Math.hypot(cx / 1.6, (cy + 0.5) * 1.4);
        if (d > w * 0.9) continue;
        const soft = d > w * 0.55;
        ctx.globalAlpha = soft ? 0.35 : 0.6;
        ctx.fillStyle = cy >= 0 ? '#c2607a' : '#ffb38a';
        ctx.fillText(soft ? (hash(cx, cy + i) < 0.5 ? '.' : ':') : cy >= 0 ? '=' : '.:'[Math.floor(hash(cx, cy) * 2)], ((fx * size + cx * 9) % size + size) % size, fy * canvas.height + cy * 10);
      }
    });
    return canvas.toDataURL('image/png');
  }

  const loop = n => Array.from({ length: n }, (_, f) => (f / n) * Math.PI * 2);

  // Dithered sky and water gradients, one pixel per dither cell (scaled up with pixelated rendering).
  function gradient(w, h, stops, invert) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let t = y / (h - 1);
        if (invert) t = 1 - t;
        const scaled = Math.max(0, Math.min(stops.length - 1.001, Math.pow(t, 1.6) * (stops.length - 1)));
        const low = Math.floor(scaled);
        const color = stops[scaled - low > BAYER[(y % 4) * 4 + (x % 4)] ? low + 1 : low];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return canvas.toDataURL('image/png');
  }

  function starTile(size, density, glyphs, alpha = 1, colors = ['#fff']) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.font = '700 10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    for (let i = 0; i < density; i++) {
      const x = 6 + hash(i, 1) * (size - 12);
      const y = 6 + hash(i, 2) * (size - 12);
      ctx.globalAlpha = (0.3 + hash(i, 3) * 0.6) * alpha;
      ctx.fillStyle = colors[Math.floor(hash(i, 6) * colors.length)];
      ctx.fillText(glyphs[Math.floor(hash(i, 4) * glyphs.length)], x, y);
    }
    return canvas.toDataURL('image/png');
  }

  function moon(cell) {
    const r = 5;
    const size = (r * 2 + 3) * cell;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.font = `700 ${cell + 1}px Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3ecd3';
    const c = size / cell / 2;
    for (let cy = 0; cy < size / cell; cy++) {
      for (let cx = 0; cx < size / cell; cx++) {
        const dx = cx + 0.5 - c;
        const dy = cy + 0.5 - c;
        const d = Math.hypot(dx, dy) / r;
        if (d > 1) continue;
        const shadow = Math.hypot(dx + r * 0.55, dy - r * 0.2) < r * 0.92;
        ctx.globalAlpha = shadow ? 0.25 : 1;
        ctx.fillText(shadow ? '.' : ramp(0.72 + (1 - d) * 0.28, cx, cy, 0.6), cx * cell + cell / 2, cy * cell + cell / 2);
      }
    }
    return canvas.toDataURL('image/png');
  }

  return {
    koi: draw(loop(8).map(phase => swimmer(26, 9, 22, koiShape, phase, [0.87, true, 0.06])), 26, 9, 9),
    shark: draw(loop(8).map(phase => swimmer(34, 11, 32, sharkShape, phase, [0.88, false, 0.03])), 34, 11, 9),
    jelly: draw(loop(8).map(phase => jelly(13, 24, phase)), 13, 24, 8),
    school: draw(loop(4).map(phase => school(23, 11, phase)), 23, 11, 9),
    nightSky: gradient(320, 130, [null, '#0f0f11', '#141417', '#19191d', '#1f1f24'], true),
    nightWater: gradient(320, 90, [null, '#0e0e10', '#121215', '#17171b']),
    reefDark: gradient(320, 200, [null, '#0d0e10', '#111215', '#15171b', '#1a1c21']),
    abyssDark: gradient(320, 200, [null, '#0e0d10', '#131116', '#18151c', '#1d1922']),
    stars: starTile(300, 30, ['·', '·', '+', '*', '*', '.'], 1, RAINBOW),
    bubbles: starTile(360, 10, ['o', '°', '.', 'o', '·'], 0.75, RAINBOW),
    glyphs: starTile(420, 22, ['+', '*', 'x', '~', '·', 'o', '%', '#'], 0.55, RAINBOW),
    moon: moon(9),
    meadow: drawColor(loop(6).map(phase => meadow(64, 14, phase)), 64, 14, 9, true),
    butterfly: draw(loop(6).map(phase => butterfly(15, 9, phase)), 15, 9, 8),
    balloonClaude: drawColor(loop(4).map(phase => balloonSprite(15, 22, phase, ['#ff8a4c', '#fff1e0'])), 15, 22, 8),
    balloonOpenai: drawColor(loop(4).map(phase => balloonSprite(15, 22, phase, ['#7ee08a', '#f2f7ee'])), 15, 22, 8),
    balloonGemini: drawColor(loop(4).map(phase => balloonSprite(15, 22, phase, ['#7aa7ff', '#b79cff'])), 15, 22, 8),
    balloonOpencode: drawColor(loop(4).map(phase => balloonSprite(15, 22, phase, ['#ff7ab6', '#ffd166'])), 15, 22, 8),
    sun: sunSprite(9, 9),
    farBalloonA: drawColor([balloonSprite(15, 22, 0, ['#ffd166', '#ff8a4c'])], 15, 22, 5),
    farBalloonB: drawColor([balloonSprite(15, 22, 0, ['#b79cff', '#fff1e0'])], 15, 22, 4),
    hills: hillsSprite(96, 9, 9),
    clouds: cloudTile(520),
    sunsetSky: gradient(320, 220, [null, '#140d1c', '#21122a', '#371838', '#5a2140', '#8e3140', '#c4503f'], false),
    gardenDark: gradient(320, 200, [null, '#0c0e0c', '#0f130f', '#121a12', '#152016']),
    fireflies: starTile(380, 16, ['*', '.', '·', '+', '*'], 0.85, ['#ffd166', '#d6f07a', '#7ee08a', '#fff1a8']),
  };
}

/* ------------------------------------------------------------------ */
/* CSS helpers                                                         */
/* ------------------------------------------------------------------ */

const area = '[data-workspace-area="conversation"]:not([data-side-chat-pane] *)';
const viewport = area + ' > [data-assistant-citation-viewport]';
const groupSpan = n => `[data-subagent-group]:not([data-side-chat-pane] *) > [aria-expanded] > [aria-hidden="true"] > span:nth-child(${n})`;
const slots = [
  { el: area + '::before', when: area, active: area + ':active::before', main: true },
  { el: `${area}:has(${groupSpan(1)})::after`, when: `${area}:has(${groupSpan(1)}`, close: ')::after', active: `${area}:active:has(${groupSpan(1)})::after`, n: 1 },
  { el: `${viewport}:has(${groupSpan(2)})::before`, when: `${viewport}:has(${groupSpan(2)}`, close: ')::before', active: `${area}:active > [data-assistant-citation-viewport]:has(${groupSpan(2)})::before`, n: 2 },
  { el: `${viewport}:has(${groupSpan(3)})::after`, when: `${viewport}:has(${groupSpan(3)}`, close: ')::after', active: `${area}:active > [data-assistant-citation-viewport]:has(${groupSpan(3)})::after`, n: 3 },
];
const providers = ['claude', 'openai', 'gemini', 'opencode'];
// How T3 Code shows a provider: the picker's model name and the provider logo,
// whose color class, inline style or SVG identifies it (the same hooks Koi pond uses).
const GEMINI_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAQAElEQVR4nOx9CbhsVXXmWvucqst7AmpQwDmoDUgQpTtGmcRIBEHhAwxEMRpCjEOa2NoK7/';
const logo = {
  claude: ':is([data-provider-kind="claude"], [class*="text-[#d97757]"], [style*="#d97757" i])',
  gemini: `:is([data-provider-kind="gemini"], [class*="text-[#5b87bf]"], [style*="#5b87bf" i], img[src*="gemini" i], svg[viewBox="0 0 128 128"] image[href^="${GEMINI_PNG}"])`,
  opencode: ':is([data-provider-kind="opencode"], svg[viewBox="0 0 32 40"] path[d^="M24 8H8V32H24V8Z"])',
};
const modelNames = { claude: ['claude', 'opus', 'sonnet', 'haiku'], gemini: ['gemini'], opencode: ['opencode'] };
const picker = '[data-chat-provider-model-picker]:not([data-side-chat-pane] *)';
const pickerIs = p => [`${picker}:is(${modelNames[p].map(name => `[aria-label*="${name}" i]`).join(', ')})`, `${picker} ${logo[p]}`];
// The picker lives in the composer, beside the conversation area, so match through the shared canvas.
const mainProvider = p => pickerIs(p).flatMap(match => [
  `${area}:has(${match})::before`,
  `[data-chat-canvas]:has(> [data-workspace-area="composer"] ${match}) > ${area}::before`,
]).join(',\n');
const subProvider = (slot, p) => `${slot.when} ${logo[p]}${slot.close}`;

function imageSprite(name, s) {
  return `--${name}-img: url("${s.url}"); --${name}-w: ${s.w}px; --${name}-h: ${s.h}px; --${name}-frames: ${s.frames - 1};`;
}

function sprite(name, s) {
  return `--${name}-mask: url("${s.url}"); --${name}-w: ${s.w}px; --${name}-h: ${s.h}px; --${name}-frames: ${s.frames - 1};`;
}

// The declarations that make a slot show creature `kind` with `color` on track `track`.
function creature(kind, { color, light, track, duration, delay = 0, frameTime = 0.9, glow, image }) {
  if (image) return [
    `width: var(--${kind}-w)`, `height: var(--${kind}-h)`,
    `background: var(--${kind}-img) 0 0 / calc((var(--${kind}-frames) + 1) * 100%) 100% no-repeat`,
    '-webkit-mask: none', 'mask: none', '--creature-glow: none',
    `animation: dither-frames-bg ${frameTime}s steps(var(--${kind}-frames), jump-none) infinite, ${track} ${duration}s linear ${delay}s infinite`,
  ].join('; ') + ';';
  return [
    `width: var(--${kind}-w)`, `height: var(--${kind}-h)`,
    `-webkit-mask: var(--${kind}-mask) 0 0 / calc((var(--${kind}-frames) + 1) * 100%) 100% no-repeat`,
    `mask: var(--${kind}-mask) 0 0 / calc((var(--${kind}-frames) + 1) * 100%) 100% no-repeat`,
    `--creature-color: ${color}`, `--creature-light: ${light}`,
    glow ? `--creature-glow: drop-shadow(0 0 6px ${color}88)` : '--creature-glow: none',
    `animation: dither-frames ${frameTime}s steps(var(--${kind}-frames), jump-none) infinite, ${track} ${duration}s linear ${delay}s infinite`,
  ].join('; ') + ';';
}

const DARTS = [[14, -18], [-16, 14], [18, 16], [-14, -16]];

function baseCss(extra = '', darts = DARTS, settle = 0.92) {
  return `@keyframes dither-frames { from { -webkit-mask-position: 0 0; mask-position: 0 0; } to { -webkit-mask-position: 100% 0; mask-position: 100% 0; } }
@keyframes dither-frames-bg { from { background-position: 0 0; } to { background-position: 100% 0; } }
${area} { position: relative; isolation: isolate; container-type: size; }
${slots.map(slot => slot.el).join(',\n')} {
  content: "";
  position: absolute;
  inset: 0 auto auto 0;
  z-index: -1;
  pointer-events: none;
  background: var(--creature-color);
  filter: var(--creature-glow);
  opacity: .9;
  transform: none;
  transition: transform 1.6s cubic-bezier(.32, .72, 0, 1), opacity .6s ease;
  animation-play-state: var(--theme-motion-state, running) !important;
}
/* Click anywhere in the chat and everything darts away. */
${slots.map((slot, i) => `${slot.active} { transform: translate(${darts[i].map(v => v + 'cqmin').join(', ')}) scale(${i % 2 ? settle : 2 - settle}); transition: transform 220ms cubic-bezier(.23, 1, .32, 1); }`).join('\n')}
${extra}
@media (prefers-reduced-motion: reduce) {
  ${slots.map(slot => slot.el).join(',\n  ')} { animation: none !important; translate: 70cqw 70cqh; transition: none; }
}
`;
}

function providerRules(kinds, tracks) {
  // kinds: provider -> [kind, options]; tracks: per slot, the track for each provider.
  let css = '';
  slots.forEach((slot, index) => {
    for (const provider of providers) {
      const [kind, options] = kinds[provider];
      const track = tracks[index][provider];
      const declarations = creature(kind, { ...options, ...track });
      if (slot.main) {
        css += (provider === 'openai' ? slot.el : mainProvider(provider)) + ` { ${declarations} }\n`;
      } else {
        css += `${provider === 'openai' ? slot.el : subProvider(slot, provider)} { ${declarations} }\n`;
      }
    }
  });
  return css;
}

/* ------------------------------------------------------------------ */
/* Themes                                                              */
/* ------------------------------------------------------------------ */

function swimTrack(name, { y, reverse = false, wobble = 5, tilt = 4 }) {
  const frames = [0, 20, 40, 60, 80, 100].map((step, i) => {
    const travel = `${step / 100} * (100cqw + 300px)`;
    const x = reverse ? `calc(100cqw + 40px - ${travel})` : `calc(${travel} - 260px)`;
    const sign = i % 2 ? 1 : -1;
    return `${step}% { translate: ${x} calc(${y}cqh + ${sign * wobble}px); rotate: ${sign * tilt}deg; }`;
  });
  return `@keyframes ${name} { ${frames.join(' ')} }\n`;
}

function riseTrack(name, { x, sway = 4 }) {
  const steps = [0, 25, 50, 75, 100];
  return `@keyframes ${name} { ${steps.map((s, i) => `${s}% { translate: calc(${x}cqw + ${(i % 2 ? 1 : -1) * sway}cqw) calc(100cqh + 40px - ${s}cqh - ${s * 2.2}px); }`).join(' ')} }\n`;
}

// Dark in both appearances: a neutral near-black ground for the colorful glyphs.
function darkPalette(canvas, accent, accentForeground = '#0b0b0c') {
  const colors = {
    canvas, chrome: '#0b0b0c', toolbar: canvas, sidebar: '#0b0b0c', sidebarForeground: '#e9e9e6', sidebarMutedForeground: '#8a8a86',
    sidebarRowSelected: '#1d1d20', sidebarBorder: '#1c1c1f', text: '#ededea', textMuted: '#8e8e8a', border: '#202024',
    surface: '#121214', surfaceRaised: '#141416', surfaceOverlay: '#18181b', messageSurface: '#1a1a1d', messageForeground: '#ededea',
    accent, accentForeground, focus: accent, codeBackground: '#121214',
  };
  return { appearance: 'dark', canvas, accent, colors, variants: { light: { ...colors } } };
}

function reefTheme(s) {
  const tracks = [
    swimTrack('reef-a', { y: 62 }), swimTrack('reef-b', { y: 30, reverse: true }),
    swimTrack('reef-c', { y: 78 }), swimTrack('reef-d', { y: 18, reverse: true }),
    riseTrack('reef-rise-a', { x: 74 }), riseTrack('reef-rise-b', { x: 20 }), riseTrack('reef-rise-c', { x: 52 }), riseTrack('reef-rise-d', { x: 88 }),
  ].join('');
  const kinds = {
    claude: ['koi', { color: '#ff8a4c', light: '#d4602a' }],
    openai: ['shark', { color: '#7ee08a', light: '#4f6176', frameTime: 1.3 }],
    gemini: ['jelly', { color: '#7aa7ff', light: '#3f69c8', glow: true, frameTime: 1.6 }],
    opencode: ['school', { color: '#ffd166', light: '#bf4f83', frameTime: 0.7 }],
  };
  const slotTracks = [
    { claude: { track: 'reef-a', duration: 42 }, openai: { track: 'reef-a', duration: 58 }, gemini: { track: 'reef-rise-a', duration: 46 }, opencode: { track: 'reef-a', duration: 30 } },
    { claude: { track: 'reef-b', duration: 38, delay: -12 }, openai: { track: 'reef-b', duration: 52, delay: -20 }, gemini: { track: 'reef-rise-b', duration: 40, delay: -14 }, opencode: { track: 'reef-b', duration: 26, delay: -8 } },
    { claude: { track: 'reef-c', duration: 47, delay: -30 }, openai: { track: 'reef-c', duration: 61, delay: -9 }, gemini: { track: 'reef-rise-c', duration: 52, delay: -33 }, opencode: { track: 'reef-c', duration: 33, delay: -19 } },
    { claude: { track: 'reef-d', duration: 44, delay: -5 }, openai: { track: 'reef-d', duration: 55, delay: -40 }, gemini: { track: 'reef-rise-d', duration: 44, delay: -26 }, opencode: { track: 'reef-d', duration: 28, delay: -3 } },
  ];
  // Creatures swimming right to left face left.
  const facing = `${slots[1].el}, ${slots[3].el} { scale: -1 1; }
${slots[1].active}, ${slots[3].active} { scale: -1 1; }
${[1, 3].map(i => subProvider(slots[i], 'gemini')).join(', ')} { scale: 1 1; }`;
  const css = `:root { ${sprite('koi', s.koi)} ${sprite('shark', s.shark)} ${sprite('jelly', s.jelly)} ${sprite('school', s.school)} }
@keyframes reef-bubbles { to { background-position: 0 -360px, 130px -770px, 0 0, 0 0; } }
${area} {
  background: url("${s.bubbles}") 0 0 / 360px 360px repeat, url("${s.glyphs}") 130px 70px / 420px 420px repeat, url("${s.reefDark}") center / 100% 100% no-repeat, #0d0e10 !important;
  image-rendering: pixelated;
  animation: reef-bubbles 60s linear infinite;
  animation-play-state: var(--theme-motion-state, running);
}
${tracks}
${baseCss(facing)}
${providerRules(kinds, slotTracks)}`;
  return {
    author,
    description: 'An ASCII reef: a koi, a shark, a jellyfish and a little school, one per provider. Click the chat and they dart away.',
    tags: ['Animated', 'ASCII', 'Dark', 'Interactive'],
    theme: {
      version: 1, id: 'ascii-reef', name: 'ASCII Reef', ...darkPalette('#0d0e10', '#7aa7ff'),
      css,
    },
  };
}

function nightTheme(s) {
  const tracks = [
    swimTrack('night-a', { y: 80, wobble: 4, tilt: 3 }), swimTrack('night-b', { y: 72, reverse: true, wobble: 3, tilt: 3 }),
    swimTrack('night-c', { y: 88, wobble: 3, tilt: 3 }), swimTrack('night-d', { y: 68, reverse: true, wobble: 3, tilt: 3 }),
  ].join('');
  const kinds = {
    claude: ['koi', { color: '#f08a4b', light: '#d4602a' }],
    openai: ['koi', { color: '#7ee08a', light: '#3d4350' }],
    gemini: ['koi', { color: '#7aa7ff', light: '#2f5fc0' }],
    opencode: ['koi', { color: '#ff7ab6', light: '#c24a7e' }],
  };
  const speed = { claude: 40, openai: 48, gemini: 36, opencode: 44 };
  const slotTracks = ['night-a', 'night-b', 'night-c', 'night-d'].map((track, i) => Object.fromEntries(providers.map(p => [p, { track, duration: speed[p] + i * 3, delay: -i * 11 }])));
  const facing = `${slots[1].el}, ${slots[3].el} { scale: -1 1; }\n${slots[1].active}, ${slots[3].active} { scale: -1 1; }`;
  const css = `:root { ${sprite('koi', s.koi)} }
@keyframes night-stars { to { background-position: -300px 0, calc(100% - 8%) 9%, 0 0, 0 100%, 0 0; } }
${area} {
  background:
    url("${s.stars}") 0 0 / 300px 300px repeat-x,
    url("${s.moon}") calc(100% - 8%) 9% / 117px 117px no-repeat,
    url("${s.nightSky}") 0 0 / 100% 62% no-repeat,
    url("${s.nightWater}") 0 100% / 100% 38% no-repeat,
    #0a0a0b !important;
  background-position: 0 0, calc(100% - 8%) 9%, 0 0, 0 100%, 0 0;
  image-rendering: pixelated;
  animation: night-stars 120s linear infinite;
  animation-play-state: var(--theme-motion-state, running);
}
${tracks}
${baseCss(facing)}
${providerRules(kinds, slotTracks)}`;
  return {
    author,
    description: 'A dithered night pond with ASCII stars, a crescent moon and koi in each provider’s color. Click the chat and they scatter.',
    tags: ['Animated', 'ASCII', 'Dither', 'Interactive'],
    theme: {
      version: 1, id: 'ascii-night', name: 'ASCII Night', ...darkPalette('#0a0a0b', '#ffd166'),
      css,
    },
  };
}

function flutterTrack(name, points) {
  const steps = points.map(([x, y], i) => {
    const at = Math.round((i / (points.length - 1)) * 100);
    return `${at}% { translate: calc(${x}cqw - 60px) calc(${y}cqh - 36px); rotate: ${i % 2 ? 8 : -8}deg; animation-timing-function: ease-in-out; }`;
  });
  return `@keyframes ${name} { ${steps.join(' ')} }\n`;
}

const composerArea = '[data-workspace-area="composer"]:not([data-side-chat-pane] *)';

function gardenTheme(s) {
  const tracks = [
    flutterTrack('garden-a', [[18, 30], [42, 18], [70, 34], [55, 52], [28, 44], [18, 30]]),
    flutterTrack('garden-b', [[78, 22], [60, 40], [36, 28], [22, 50], [64, 58], [78, 22]]),
    flutterTrack('garden-c', [[40, 56], [70, 46], [84, 30], [52, 20], [30, 36], [40, 56]]),
    flutterTrack('garden-d', [[10, 48], [30, 22], [58, 30], [86, 50], [44, 60], [10, 48]]),
  ].join('');
  const kinds = {
    claude: ['butterfly', { color: '#ff8a4c', light: '#d4602a', glow: true, frameTime: 0.5 }],
    openai: ['butterfly', { color: '#7ee08a', light: '#3d7a45', glow: true, frameTime: 0.62 }],
    gemini: ['butterfly', { color: '#7aa7ff', light: '#3f69c8', glow: true, frameTime: 0.55 }],
    opencode: ['butterfly', { color: '#ff7ab6', light: '#bf4f83', glow: true, frameTime: 0.46 }],
  };
  const speed = { claude: 38, openai: 46, gemini: 42, opencode: 34 };
  const slotTracks = ['garden-a', 'garden-b', 'garden-c', 'garden-d'].map((track, i) => Object.fromEntries(providers.map(p => [p, { track, duration: speed[p] + i * 4, delay: -i * 7 }])));
  const css = `:root { ${sprite('butterfly', s.butterfly)} }
@keyframes garden-fireflies { to { background-position: 40px -380px, 0 0; } }
@keyframes garden-sway { to { background-position: 0 -${s.meadow.h * s.meadow.frames}px; } }
${area} {
  background: url("${s.fireflies}") 0 0 / 380px 380px repeat, url("${s.gardenDark}") center / 100% 100% no-repeat, #0c0e0c !important;
  image-rendering: pixelated;
  animation: garden-fireflies 46s linear infinite;
  animation-play-state: var(--theme-motion-state, running);
}
/* The meadow grows along the bottom of the chat, behind the composer. */
${composerArea} { isolation: isolate; }
${composerArea}::before {
  content: "";
  position: absolute;
  inset: auto 0 0 0;
  height: ${s.meadow.h}px;
  z-index: -1;
  pointer-events: none;
  background: url("${s.meadow.url}") 0 0 / ${s.meadow.w}px ${s.meadow.h * s.meadow.frames}px repeat-x;
  image-rendering: pixelated;
  animation: garden-sway 2.8s steps(${s.meadow.frames}) infinite;
  animation-play-state: var(--theme-motion-state, running);
}
@media (prefers-reduced-motion: reduce) { ${composerArea}::before, ${area} { animation: none !important; } }
${tracks}
${baseCss()}
${providerRules(kinds, slotTracks)}`;
  return {
    author,
    description: 'An ASCII meadow of daisies, tulips and sunflowers swaying under fireflies, with a butterfly for each provider. Click the chat to scatter them.',
    tags: ['Animated', 'ASCII', 'Nature', 'Interactive'],
    theme: { version: 1, id: 'ascii-garden', name: 'ASCII Garden', ...darkPalette('#0c0e0c', '#7ee08a'), css },
  };
}

function balloonsTheme(s) {
  const tracks = [
    riseTrack('sunset-a', { x: 66, sway: 3 }), riseTrack('sunset-b', { x: 24, sway: 4 }),
    riseTrack('sunset-c', { x: 46, sway: 2 }), riseTrack('sunset-d', { x: 84, sway: 3 }),
  ].join('');
  const kinds = {
    claude: ['balloonClaude', { image: true, frameTime: 0.6 }],
    openai: ['balloonOpenai', { image: true, frameTime: 0.7 }],
    gemini: ['balloonGemini', { image: true, frameTime: 0.66 }],
    opencode: ['balloonOpencode', { image: true, frameTime: 0.56 }],
  };
  const speed = { claude: 70, openai: 86, gemini: 78, opencode: 64 };
  const slotTracks = ['sunset-a', 'sunset-b', 'sunset-c', 'sunset-d'].map((track, i) => Object.fromEntries(providers.map(p => {
    const duration = speed[p] + i * 9;
    return [p, { track, duration, delay: -Math.round(duration * (0.38 + i * 0.17)) }];
  })));
  const still = '0 100%, 50% calc(100% - 26px), center';
  const far = (x1, y1, x2, y2) => [`${x1}% ${y1}%`, `${x2}% ${y2}%`];
  const [farA0, farA1] = far(14, 70, 18, -30);
  const [farB0, farB1] = far(80, 95, 76, -20);
  const depth = `${slots[1].el} { scale: .72; opacity: .85; }
${slots[2].el} { scale: .56; opacity: .75; }
${slots[3].el} { scale: .84; opacity: .9; }`;
  const css = `:root { ${['Claude', 'Openai', 'Gemini', 'Opencode'].map(name => imageSprite('balloon' + name, s['balloon' + name])).join(' ')} }
@keyframes sunset-clouds {
  from { background-position: ${farA0}, ${farB0}, 0 14%, ${still}; }
  to { background-position: ${farA1}, ${farB1}, -520px 14%, ${still}; }
}
${area} {
  background:
    url("${s.farBalloonA.url}") ${farA0} / ${s.farBalloonA.w}px ${s.farBalloonA.h}px no-repeat,
    url("${s.farBalloonB.url}") ${farB0} / ${s.farBalloonB.w}px ${s.farBalloonB.h}px no-repeat,
    url("${s.clouds}") 0 14% / 520px auto repeat-x,
    url("${s.hills.url}") 0 100% / ${s.hills.w}px ${s.hills.h}px repeat-x,
    url("${s.sun.url}") 50% calc(100% - 26px) / ${s.sun.w}px ${s.sun.h}px no-repeat,
    url("${s.sunsetSky}") center / 100% 100% no-repeat,
    #140d1c !important;
  image-rendering: pixelated;
  animation: sunset-clouds 110s linear infinite;
  animation-play-state: var(--theme-motion-state, running);
}
@media (prefers-reduced-motion: reduce) { ${area} { animation: none !important; } }
${tracks}
${baseCss(depth, [[0, -22], [2, -16], [-2, -26], [0, -19]], 1)}
${providerRules(kinds, slotTracks)}`;
  return {
    author,
    description: 'Hot-air balloons drift up through a dithered sunset over ASCII hills, a different balloon for each provider. Click the chat and they rise.',
    tags: ['Animated', 'ASCII', 'Dither', 'Interactive'],
    theme: { version: 1, id: 'sunset-balloons', name: 'Sunset Balloons', ...darkPalette('#140d1c', '#ff8a4c'), css },
  };
}

function jelliesTheme(s) {
  const tracks = [
    riseTrack('jelly-a', { x: 72, sway: 3 }), riseTrack('jelly-b', { x: 22, sway: 5 }),
    riseTrack('jelly-c', { x: 48, sway: 4 }), riseTrack('jelly-d', { x: 86, sway: 2 }),
  ].join('');
  const kinds = {
    claude: ['jelly', { color: '#ff8a4c', light: '#c8562a', glow: true, frameTime: 1.4 }],
    openai: ['jelly', { color: '#7ee08a', light: '#5c5480', glow: true, frameTime: 1.9 }],
    gemini: ['jelly', { color: '#7aa7ff', light: '#3d63c4', glow: true, frameTime: 1.6 }],
    opencode: ['jelly', { color: '#ff7ab6', light: '#b8457f', glow: true, frameTime: 1.2 }],
  };
  const speed = { claude: 34, openai: 46, gemini: 40, opencode: 30 };
  const slotTracks = ['jelly-a', 'jelly-b', 'jelly-c', 'jelly-d'].map((track, i) => Object.fromEntries(providers.map(p => [p, { track, duration: speed[p] + i * 4, delay: -i * 9 - 4 }])));
  const css = `:root { ${sprite('jelly', s.jelly)} }
@keyframes jelly-bubbles { to { background-position: 0 -360px, 130px -770px, 0 0, 0 0; } }
${area} {
  background: url("${s.bubbles}") 0 0 / 360px 360px repeat, url("${s.glyphs}") 130px 70px / 420px 420px repeat, url("${s.abyssDark}") center / 100% 100% no-repeat, #0e0d10 !important;
  image-rendering: pixelated;
  animation: jelly-bubbles 50s linear infinite;
  animation-play-state: var(--theme-motion-state, running);
}
${tracks}
${baseCss()}
${providerRules(kinds, slotTracks)}`;
  return {
    author,
    description: 'Dithered jellyfish pulse up through dark water, a different glow for each provider. Click the chat to make them jump.',
    tags: ['Animated', 'Dither', 'Nature', 'Interactive'],
    theme: {
      version: 1, id: 'dither-jellies', name: 'Dither Jellies', ...darkPalette('#0e0d10', '#ff7ab6'),
      css,
    },
  };
}

/* ------------------------------------------------------------------ */

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const raw = await page.evaluate(renderSprites);
  if (process.env.DUMP_SPRITES) {
    for (const [key, value] of Object.entries(raw)) {
      const url = typeof value === 'string' ? value : value.url;
      await writeFile(join(process.env.DUMP_SPRITES, key + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
  }
  const sprites = JSON.parse(execFileSync('python3', [join(root, 'scripts/compress-png.py')], { input: JSON.stringify(raw), maxBuffer: 1 << 26 }).toString());
  for (const make of [reefTheme, nightTheme, jelliesTheme, gardenTheme, balloonsTheme]) {
    const pack = make(sprites);
    const json = JSON.stringify(pack, null, 2) + '\n';
    const file = join(root, 'community', pack.theme.id + '.json');
    await writeFile(file, json);
    console.log(pack.theme.id, (json.length / 1024).toFixed(1) + ' KB', 'css', pack.theme.css.length);
  }
} finally {
  await browser.close();
}
