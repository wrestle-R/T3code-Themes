'use client';

import Link from 'next/link';
import { ArrowUpRight01Icon, Download04Icon, FavouriteIcon, Search01Icon } from '@hugeicons/core-free-icons';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Icon } from './glyph';
import { signIn } from 'next-auth/react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
// FlexCarousel draws with WebGL, so it only renders in the browser.
const FlexCarousel = dynamic(() => import('../../reactbits/FlexCarousel'), { ssr: false });
import { cn, field } from '../lib/cn';

const ease = [0.23, 1, 0.32, 1];

/** A number that rolls in from above or below when it changes. */
function Rolling({ value }) {
  const previous = useRef(value);
  const from = previous.current;
  const animate = typeof value === 'number' && typeof from === 'number' && value !== from;
  const direction = animate && value < from ? -1 : 1;
  useEffect(() => { previous.current = value; }, [value]);
  return (
    <span className="relative inline-flex overflow-hidden tabular-nums">
      <motion.span key={String(value)} className="inline-block"
        initial={animate ? { y: direction * 9, opacity: 0, filter: 'blur(2px)' } : false}
        animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.24, ease }}>
        {value}
      </motion.span>
    </span>
  );
}

function Burst({ trigger }) {
  if (!trigger) return null;
  return (
    <span key={trigger} aria-hidden="true" className="pointer-events-none absolute left-[18px] top-1/2">
      {Array.from({ length: 7 }, (_, i) => {
        const angle = (i / 7) * Math.PI * 2 - Math.PI / 2;
        return (
          <motion.span key={i} className="absolute size-1 rounded-full bg-love"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(angle) * 15, y: Math.sin(angle) * 15, opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.5, ease }} />
        );
      })}
    </span>
  );
}

function TagFilter({ tags, value, onChange }) {
  return (
    <div role="group" aria-label="Filter by tag" className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
      {['', ...tags].map(tag => {
        const active = value === tag;
        return (
          <button key={tag || 'all'} type="button" aria-pressed={active} onClick={() => onChange(tag)}
            className={cn('relative h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-[color,transform] duration-150 ease-out-strong active:scale-[.97]',
              active ? 'text-bg' : 'text-muted hover:text-ink')}>
            {active && <motion.span layoutId="tag-pill" aria-hidden="true" transition={{ type: 'spring', duration: 0.35, bounce: 0.12 }}
              className="absolute inset-0 rounded-full bg-ink" />}
            <span className="relative">{tag || 'All'}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeGallery({ catalog }) {
  const [stats, setStats] = useState(null);
  const [likesAuth, setLikesAuth] = useState(null);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bursts, setBursts] = useState({});
  const searchRef = useRef(null);
  const tags = [...new Set(catalog.flatMap(theme => theme.tags))].sort();
  const needle = query.trim().toLowerCase();
  const visible = catalog.filter(theme => (!tag || theme.tags.includes(tag)) &&
    [theme.name, theme.description, theme.author, ...theme.tags].some(value => value.toLowerCase().includes(needle)))
    .sort((left, right) => (stats?.[right.slug]?.likes || 0) - (stats?.[left.slug]?.likes || 0));

  async function refresh() {
    const response = await fetch('/api/theme-stats', { cache: 'no-store' });
    if (!response.ok) throw new Error('Counts are temporarily unavailable.');
    setLikesAuth(response.headers.get('X-Theme-Likes-Auth'));
    setStats(await response.json());
  }

  useEffect(() => {
    refresh().catch(() => setError('Likes and download counts are temporarily unavailable.'));
  }, []);

  // "/" jumps to search, like most docs sites.
  useEffect(() => {
    const onKey = event => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function changeSession() {
    setBusy(true);
    setError('');
    try {
      await signIn('github', { callbackUrl: '/' });
    } catch {
      setError('Could not connect to sign-in. Try again.');
      setBusy(false);
    }
  }

  async function like(slug) {
    if (likesAuth === 'sign-in') return changeSession();
    const previous = stats[slug];
    const liked = !previous.liked;
    if (liked) setBursts(current => ({ ...current, [slug]: (current[slug] || 0) + 1 }));
    setBusy(true);
    setError('');
    setStats({ ...stats, [slug]: { ...previous, liked, likes: previous.likes + (liked ? 1 : -1) } });
    try {
      const response = await fetch('/api/theme-stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, liked }),
      });
      if (response.status === 401) {
        setLikesAuth('sign-in');
        setStats(Object.fromEntries(Object.entries(stats).map(([key, counts]) => [key, { ...counts, liked: false }])));
        setError('Your session expired. Sign in with GitHub to like themes.');
        return;
      }
      if (!response.ok) throw new Error();
      setStats(await response.json());
    } catch {
      setStats(stats);
      setError('Could not save your like. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function download(event, slug) {
    event.preventDefault();
    if (busy) return;
    const previous = stats?.[slug];
    setBusy(true);
    setError('');
    if (previous) setStats({ ...stats, [slug]: { ...previous, downloads: previous.downloads + 1 } });
    try {
      const response = await fetch(event.currentTarget.href);
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = slug + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      await refresh().catch(() => {
        if (previous) setStats(stats);
      });
    } catch {
      if (previous) setStats(stats);
      setError('Could not download the theme. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const [active, setActive] = useState(0);
  const router = useRouter();
  const current = visible[Math.min(active, visible.length - 1)];
  const carouselKey = visible.map(theme => theme.slug).join('|');
  useEffect(() => setActive(0), [carouselKey]);

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className={cn(field, 'group flex h-10 items-center gap-2 rounded-full pl-3.5 pr-2 focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--accent-soft)] md:w-72')}>
          <Icon icon={Search01Icon} size={15} className="shrink-0 text-faint transition-colors group-focus-within:text-ink" />
          <input ref={searchRef} type="search" aria-label="Search themes" placeholder="Search themes" value={query} onChange={event => setQuery(event.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint focus-visible:outline-none" />
          <kbd aria-hidden="true" className="hidden h-6 min-w-6 place-items-center rounded-md border border-line bg-surface-2 px-1.5 font-mono text-[11px] text-faint group-focus-within:hidden sm:grid">/</kbd>
        </label>
        <TagFilter tags={tags} value={tag} onChange={setTag} />
      </div>
      {error && <p role="status" className="mb-4 text-[13px] text-muted">{error}</p>}
      {!visible.length && (
        <p className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center text-sm text-muted">
          No themes match. Try another search or tag.
        </p>
      )}

      {visible.length > 0 && <>
        {/* The live row: an infinite FlexCarousel of each theme's preview. Click the front card to open it. */}
        <div className="relative -mx-4 h-[clamp(320px,46vw,580px)] sm:-mx-6 lg:mx-[calc(-50vw+50%)]">
          <FlexCarousel key={carouselKey} className="text-ink"
            items={visible.map(theme => ({ src: theme.image, alt: theme.name + ' theme preview', title: theme.name, subtitle: theme.author }))}
            cardHeight={0.78} gap={22} radius={18} fit="landscape" captions={false} autoplay interval={4.5}
            focusOnClick={false} captureWheel={false} intro="rise"
            onChange={index => setActive(index)}
            onSelect={index => router.push('/' + visible[index].slug)} />
        </div>
        {current && (
          <div key={current.slug} className="mx-auto mt-2 flex max-w-xl animate-rise flex-col items-center text-center">
            <Link href={'/' + current.slug} aria-label={'Open ' + current.name + ' in the studio'}
              className="group inline-flex items-center gap-2 text-[22px] font-semibold tracking-[-0.03em] transition-colors hover:text-ink-2">
              {current.name}
              <Icon icon={ArrowUpRight01Icon} size={18} className="text-muted transition-transform duration-200 ease-out-strong group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
            <p className="mt-1 text-sm text-muted">{current.description}</p>
          </div>
        )}

        <div className="mt-14">
          <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">All themes</p>
          <div className="theme-grid grid gap-px overflow-hidden rounded-2xl border border-line bg-line">
            {visible.map((theme, index) => {
              const { slug } = theme;
              const counts = stats?.[slug];
              const handle = theme.github?.split('github.com/')[1];
              const isCurrent = index === active;
              return (
                <article key={slug} aria-labelledby={slug + '-title'} data-current={isCurrent || undefined}
                  className="theme group/card grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-surface px-3 py-3 transition-colors duration-200 hover:bg-surface-2 data-current:bg-surface-2 sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:px-4">
                  <Link href={'/' + slug} tabIndex={-1} aria-hidden="true" className="relative block h-12 w-[76px] overflow-hidden rounded-lg border border-line bg-surface-3 sm:h-14 sm:w-[90px]">
                    <img src={theme.image} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-out-strong group-hover/card:scale-105" />
                  </Link>
                  <div className="min-w-0">
                    <Link className="theme-title inline-flex max-w-full items-center gap-1.5" href={'/' + slug}>
                      <h2 id={slug + '-title'} className="truncate text-[15px] font-semibold tracking-[-0.02em]">{theme.name}</h2>
                    </Link>
                    <p className="truncate text-[13px] text-muted">{theme.description}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 sm:hidden">
                      {theme.github ? <a href={theme.github} className="mr-1 text-[12px] font-medium text-ink-2">{theme.author}</a> : <span className="mr-1 text-[12px] font-medium text-ink-2">{theme.author}</span>}
                    </div>
                  </div>
                  <div className="hidden min-w-0 flex-wrap items-center gap-1 sm:flex">
                    <span className="mr-1.5 inline-flex items-center gap-1.5 text-[13px]">
                      {handle && <img src={`https://github.com/${handle}.png?size=40`} alt="" width={18} height={18} loading="lazy" className="size-[18px] rounded-full border border-line" />}
                      {theme.github ? <a href={theme.github} className="font-medium text-ink-2 transition-colors hover:text-ink">{theme.author}</a> : <span className="font-medium text-ink-2">{theme.author}</span>}
                    </span>
                    {theme.tags.map(value => (
                      <button type="button" key={value} onClick={() => setTag(value)}
                        className="h-6 rounded-full border border-line px-2 font-mono text-[10.5px] text-faint transition-[color,border-color] duration-150 hover:border-line-strong hover:text-ink">
                        {value}
                      </button>
                    ))}
                  </div>
                  <div className="theme-engagement flex items-center gap-1">
                    <button type="button" aria-pressed={likesAuth === 'signed-in' ? Boolean(counts?.liked) : undefined}
                      aria-label={(likesAuth === 'sign-in' ? 'Sign in with GitHub to like ' : 'Like ') + theme.name}
                      disabled={!counts || likesAuth === 'unavailable'} aria-disabled={busy || undefined} onClick={() => { if (!busy) like(slug); }}
                      className={cn('relative inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 font-mono text-xs transition-[color,background-color,transform] duration-150 ease-out-strong hover:bg-surface-3 active:scale-[.94] disabled:opacity-60',
                        counts?.liked ? 'text-love' : 'text-muted hover:text-ink')}>
                      <Burst trigger={bursts[slug]} />
                      <motion.span key={bursts[slug] || 0} className="grid place-items-center"
                        initial={bursts[slug] ? { scale: 0.6 } : false} animate={{ scale: 1 }}
                        transition={{ type: 'spring', duration: 0.45, bounce: 0.5 }}>
                        <Icon icon={FavouriteIcon} size={14} strokeWidth={1.9} className={counts?.liked ? '[&_path]:fill-current' : undefined} />
                      </motion.span>
                      <Rolling value={counts?.likes ?? '–'} />
                    </button>
                    <a href={'/api/theme-download/' + slug} download onClick={event => download(event, slug)}
                      aria-disabled={busy || undefined} aria-label={'Download ' + theme.name + ' JSON'}
                      className="group/dl inline-flex h-8 items-center gap-1.5 rounded-full border border-line pl-2.5 pr-3 font-mono text-xs text-ink-2 transition-[color,background-color,border-color,transform] duration-150 ease-out-strong hover:border-line-strong hover:text-ink active:scale-[.95]">
                      <Icon icon={Download04Icon} size={14} strokeWidth={1.9} className="transition-transform duration-200 ease-out-strong group-hover/dl:translate-y-px" />
                      <span className="download-count"><Rolling value={counts?.downloads ?? '–'} /></span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </>}
    </>
  );
}
