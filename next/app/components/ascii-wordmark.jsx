'use client';

import { useEffect, useRef } from 'react';

const RAMP = '.:-=+*#%@';

function hash(a, b) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * A word drawn out of ASCII glyphs in the page's ink color. A soft highlight
 * sweeps across it, and letters near the pointer brighten and resettle.
 */
export function AsciiWordmark({ text, className }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas.parentElement;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cols = 0, rows = 0, cell = 10, dpr = 1, mask = null, raf = 0, last = 0, visible = true;
    const pointer = { x: -99, y: -99 };
    // 0..1, eases toward 1 while the pointer is over the word.
    let hover = 0, hoverTarget = 0;
    const start = performance.now();

    function style(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

    function resize() {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = width < 640 ? 6 : width < 1100 ? 8 : 10;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      // Rasterize the word at one pixel per cell, then read it back as coverage.
      const off = document.createElement('canvas');
      off.width = cols;
      off.height = rows;
      const o = off.getContext('2d');
      const family = style('--font-departure') || 'ui-monospace';
      // measureText can under-report heavy weights, so fit by the ink actually drawn.
      // Departure Mono's space is a full cell wide, so words are laid out with a tighter gap.
      const words = text.split(' ');
      const layout = () => {
        const widths = words.map(word => o.measureText(word).width);
        const gap = o.measureText('M').width * 0.15;
        return { widths, gap, total: widths.reduce((sum, w) => sum + w, 0) + gap * (words.length - 1) };
      };
      const render = size => {
        o.clearRect(0, 0, cols, rows);
        o.font = `400 ${size}px ${family}, ui-monospace, monospace`;
        o.textAlign = 'left';
        o.textBaseline = 'middle';
        o.fillStyle = '#fff';
        const { widths, gap, total } = layout();
        let x = cols / 2 - total / 2;
        words.forEach((word, i) => { o.fillText(word, x, rows * 0.54); x += widths[i] + gap; });
        return o.getImageData(0, 0, cols, rows).data;
      };
      const inkWidth = data => {
        let left = cols, right = -1;
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          if (data[(y * cols + x) * 4 + 3] > 40) { if (x < left) left = x; if (x > right) right = x; }
        }
        return right - left + 1;
      };
      let size = rows * 0.92;
      o.font = `400 ${size}px ${family}, ui-monospace, monospace`;
      const measured = layout().total;
      if (measured > cols * 0.94) size *= (cols * 0.94) / measured;
      let data = render(size);
      // Ink clipped at the canvas edge reads narrower than it is, so settle over a few passes.
      for (let pass = 0; pass < 3; pass++) {
        const wide = inkWidth(data);
        if (wide <= cols * 0.94) break;
        size *= (cols * 0.9) / wide;
        data = render(size);
      }
      mask = new Float32Array(cols * rows);
      for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] / 255;
      draw();
    }

    function draw() {
      if (!mask) return;
      const t = (performance.now() - start) / 1000;
      const ink = style('--ink') || '#f2f2f0';
      const faint = style('--faint') || '#57575a';
      const light = document.documentElement.dataset.appearance === 'light';
      hover += (hoverTarget - hover) * 0.12;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cols * cell, rows * cell);
      ctx.font = `400 ${cell + 1}px ${style('--font-departure') || 'ui-monospace'}, ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sweep = ((t * 0.18) % 1.4 - 0.2) * cols;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const m = mask[y * cols + x];
          if (m < 0.35) {
            if (hash(x, y) > 0.985) { ctx.globalAlpha = 0.18; ctx.fillStyle = faint; ctx.fillText('.', x * cell + cell / 2, y * cell + cell / 2); }
            continue;
          }
          const near = Math.max(0, 1 - Math.hypot(x - pointer.x, (y - pointer.y) * 1.4) / 14);
          const glow = Math.max(0, 1 - Math.abs(x - sweep) / (cols * 0.08));
          const tone = Math.min(1, m * 0.55 + glow * 0.35 + near * 0.45 + (hash(x, y + Math.floor(t * 3)) - 0.5) * 0.12);
          const glyph = RAMP[Math.min(RAMP.length - 1, Math.floor(tone * RAMP.length))];
          const px = x * cell + cell / 2, py = y * cell + cell / 2;
          const alpha = 0.28 + tone * 0.72;
          // On hover a cool band (teal → blue → violet) flows through the letters, brightest by the pointer.
          const cool = hover * Math.min(1, 0.6 + near * 0.8);
          if (cool < 0.99) { ctx.globalAlpha = alpha * (1 - cool); ctx.fillStyle = ink; ctx.fillText(glyph, px, py); }
          if (cool > 0.01) {
            const wave = 0.5 + 0.5 * Math.sin(x / cols * Math.PI * 2.2 - t * 1.4 + y * 0.12);
            ctx.globalAlpha = Math.min(1, alpha + 0.15) * cool;
            ctx.fillStyle = `hsl(${172 + wave * 98} 88% ${light ? 44 : 68}%)`;
            ctx.fillText(glyph, px, py);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (now - last < 50 || document.documentElement.dataset.themeTransition !== undefined) return;
      last = now;
      draw();
    }
    function schedule() {
      cancelAnimationFrame(raf);
      if (!reduced && visible && !document.hidden) raf = requestAnimationFrame(loop);
    }
    const onMove = event => {
      const rect = host.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) / cell;
      pointer.y = (event.clientY - rect.top) / cell;
      hoverTarget = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom ? 1 : 0;
    };
    const sized = new ResizeObserver(resize);
    sized.observe(host);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
    seen.observe(host);
    const watcher = new MutationObserver(draw);
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
    window.addEventListener('pointermove', onMove, { passive: true });
    const onLeave = () => { hoverTarget = 0; };
    host.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', schedule);
    document.fonts?.ready.then(resize);
    resize();
    return () => {
      cancelAnimationFrame(raf);
      sized.disconnect();
      seen.disconnect();
      watcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [text]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
