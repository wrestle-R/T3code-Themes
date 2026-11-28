'use client';

import { useEffect } from 'react';

/**
 * In-page links (like "How to install") glide to their section instead of
 * jumping. Done per click rather than with CSS scroll-behavior so scripted
 * scrolling stays instant. Reduced motion keeps the jump.
 */
export function SmoothAnchors() {
  useEffect(() => {
    const onClick = event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('a[href^="#"]');
      const id = link?.getAttribute('href').slice(1);
      const target = id && document.getElementById(decodeURIComponent(id));
      if (!target) return;
      event.preventDefault();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      history.pushState(null, '', '#' + id);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}
