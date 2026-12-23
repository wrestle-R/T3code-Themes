import Link from 'next/link';
import { ThemeGallery } from '../components/theme-gallery';
import { getCatalog } from '../lib/catalog';
import { githubSession } from '../lib/github-auth';
import { button, cn, container, eyebrow } from '../lib/cn';

export const metadata = { title: 'My themes' };
export const dynamic = 'force-dynamic';

const legacyOwners = {
  'koi-pond': ['179145430'],
  'nightfall-christmas': ['179145430'],
  'dark-texture': ['179145430'],
  'virar-fast': ['143933715'],
  minecraft: ['160257872', '107079652'],
};

export default async function MyThemes() {
  const session = await githubSession();
  const catalog = session ? (await getCatalog()).filter(theme => {
    if (theme.listed === false) return false;
    if (legacyOwners[theme.slug]?.includes(session.githubId)) return true;
    if (theme.githubId) return theme.githubId === session.githubId;
    return session.githubLogin && theme.github?.toLowerCase() === 'https://github.com/' + session.githubLogin.toLowerCase();
  }) : [];

  return (
    <main id="main" className={cn(container, 'gallery pb-20 pt-10 sm:pt-16')}>
      <header className="mb-8 max-w-2xl">
        <p className={eyebrow}>Your corner</p>
        <h1 className="mt-2 text-[36px] font-semibold leading-[1.05] tracking-[-0.045em] sm:text-[48px]">My themes</h1>
        <p className="mt-3 text-base text-muted">{session ? 'Your published themes in the collection.' : 'Sign in with GitHub to see your themes.'}</p>
      </header>
      {!!catalog.length && <section id="themes" aria-label="Published themes"><ThemeGallery catalog={catalog} /></section>}
      {session && !catalog.length && (
        <p className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center text-sm text-muted">You haven’t published a theme yet.</p>
      )}
      {session && <Link className={button({ className: 'open-theme mt-6 rounded-full' })} href="/submit">Submit a theme</Link>}
    </main>
  );
}
