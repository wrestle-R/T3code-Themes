'use client';

import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Smooth, eased page scrolling with Lenis. Scrollable panels inside the page
 * (the studio editor, the JSON editor) keep their own scrolling, and reduced
 * motion turns the easing off. In-page links like "How to install" glide to
 * their section, stopping just under the sticky header.
 */
export function SmoothScroll() {
  const lenis = useRef(null);
  const pathname = usePathname();

  useEffect(() => {
    const instance = new Lenis({ lerp: 0.1, autoRaf: true, allowNestedScroll: true, stopInertiaOnNavigate: true });
    lenis.current = instance;
    window.lenis = instance;

    const onClick = event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('a[href^="#"]');
      const id = link?.getAttribute('href').slice(1);
      const target = id && document.getElementById(decodeURIComponent(id));
      if (!target) return;
      event.preventDefault();
      // Lenis honors the target's scroll-margin-top, which globals.css sets to clear the header.
      instance.scrollTo(target, { duration: 1.2 });
      history.pushState(null, '', '#' + id);
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      instance.destroy();
      lenis.current = null;
      if (window.lenis === instance) delete window.lenis;
    };
  }, []);

  // A new page starts at the top, with no leftover momentum from the last one.
  useEffect(() => {
    if (!location.hash) lenis.current?.scrollTo(0, { immediate: true, force: true });
  }, [pathname]);

  return null;
}
