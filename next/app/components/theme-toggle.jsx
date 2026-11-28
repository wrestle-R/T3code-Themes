'use client';

import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { button } from '../lib/cn';

export const modeKey = 't3-themes-site-mode';

// Runs before the first paint so the page never flashes the wrong appearance.
export const appearanceScript = `try{var s=localStorage.getItem('${modeKey}');document.documentElement.dataset.appearance=s==='light'?s:'dark'}catch(e){}`;

function readAppearance() {
  return document.documentElement.dataset.appearance === 'light' ? 'light' : 'dark';
}

/**
 * Switches appearance by sliding the new look in over the old one (a View
 * Transition, styled in globals.css). Press D anywhere to switch.
 * Browsers without View Transitions switch instantly.
 */
export function ThemeToggle() {
  const [appearance, setAppearance] = useState(null);

  function apply(next) {
    document.documentElement.dataset.appearance = next;
    setAppearance(next);
    try { localStorage.setItem(modeKey, next); } catch {}
  }

  function toggle() {
    const next = readAppearance() === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduced) return apply(next);
    root.dataset.themeTransition = '';
    const transition = document.startViewTransition(() => flushSync(() => apply(next)));
    transition.finished.finally(() => delete root.dataset.themeTransition);
  }

  useEffect(() => {
    setAppearance(readAppearance());
    const onKey = event => {
      if (event.key.toLowerCase() !== 'd' || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dark = appearance !== 'light';
  return (
    <button type="button" onClick={toggle}
      aria-label={dark ? 'Switch to light appearance' : 'Switch to dark appearance'}
      title="Switch appearance (D)"
      className={button({ variant: 'secondary', size: 'icon', className: 'rounded-full' })}>
      <motion.svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" initial={false}
        animate={{ rotate: dark ? 0 : 180 }} transition={{ type: 'spring', duration: 0.7, bounce: 0.2 }}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
      </motion.svg>
    </button>
  );
}
