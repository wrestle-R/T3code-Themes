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
      const family = style('--font-schibsted') || 'system-ui';
      // measureText can under-report heavy weights, so fit by the ink actually drawn.
      const render = size => {
        o.clearRect(0, 0, cols, rows);
        o.font = `800 ${size}px ${family}, system-ui, sans-serif`;
        o.textAlign = 'center';
        o.textBaseline = 'middle';
        o.fillStyle = '#fff';
        o.fillText(text, cols / 2, rows * 0.54);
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
      o.font = `800 ${size}px ${family}, system-ui, sans-serif`;
      const measured = o.measureText(text).width;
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
          ctx.globalAlpha = 0.28 + tone * 0.72;
          ctx.fillStyle = ink;
          ctx.fillText(RAMP[Math.min(RAMP.length - 1, Math.floor(tone * RAMP.length))], x * cell + cell / 2, y * cell + cell / 2);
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
    };
    const sized = new ResizeObserver(resize);
    sized.observe(host);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
    seen.observe(host);
    const watcher = new MutationObserver(draw);
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', schedule);
    document.fonts?.ready.then(resize);
    resize();
    return () => {
      cancelAnimationFrame(raf);
      sized.disconnect();
      seen.disconnect();
      watcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [text]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
