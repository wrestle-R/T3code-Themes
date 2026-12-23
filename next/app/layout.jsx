import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import Link from 'next/link';
import { Analytics } from '@vercel/analytics/next';
import localFont from 'next/font/local';
import { Geist } from 'next/font/google';
import { HeaderShell, SiteNavigation } from './components/site-controls';
import { PreviewStylesProvider } from './components/preview-styles';
import { appearanceScript } from './components/theme-toggle';
import { SiteSoundProvider } from './components/site-sound';
import { SiteFooter } from './components/site-footer';
import { SmoothScroll } from './components/smooth-scroll';
import { githubSignInAvailable } from './lib/github-auth';
import { cn, container } from './lib/cn';
import './globals.css';
import './model-picker.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });

// Departure Mono by Helena Zhang, SIL Open Font License 1.1.
const departure = localFont({
  src: '../public/assets/departure-mono.woff2',
  variable: '--font-departure',
  display: 'swap',
});

export const metadata = {
  metadataBase: new URL('https://t3code-themes.vercel.app'),
  title: { default: 'Themes for T3 Code', template: '%s · T3 Code themes' },
  description: 'Browse, customize, and download animated and static themes for T3 Code.',
  icons: { icon: [{ url: '/brand/mark.svg', type: 'image/svg+xml' }, { url: '/brand/mark-32.png', sizes: '32x32' }], apple: '/brand/mark-180.png' },
};

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0a0a0a' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

function Wordmark() {
  return (
    <Link href="/" className="group inline-flex h-11 items-center gap-2.5 rounded-lg font-display text-[15px] font-semibold tracking-[-0.02em]">
      <img src="/brand/mark.svg" alt="" width={28} height={28}
        className="size-7 rounded-[8px] shadow-[0_0_0_1px_var(--line)] transition-transform duration-500 ease-out-strong group-hover:rotate-90 group-active:scale-95" />
      <span>T3 Code <span className="font-mono text-[13px] font-normal tracking-normal text-muted">themes</span></span>
    </Link>
  );
}

export default async function RootLayout({ children }) {
  const previewCss = (await Promise.all(['preview-frame.css', 'model-picker.css'].map(file =>
    readFile(join(process.cwd(), 'app', file), 'utf8')))).join('\n');
  return (
    <html lang="en" suppressHydrationWarning className={cn(geist.variable, departure.variable)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
      </head>
      <body>
        <SiteSoundProvider>
          <a href="#main"
            className="fixed left-3 top-3 z-50 -translate-y-[200%] rounded-lg bg-ink px-3 py-2 text-sm font-medium text-bg transition-transform focus:translate-y-0">
            Skip to content
          </a>
          <HeaderShell>
            <div className={cn(container, '[body:has(.studio)_&]:max-w-[1480px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 sm:h-16 sm:flex-nowrap sm:py-0')}>
              <Wordmark />
              <SiteNavigation githubSignInAvailable={githubSignInAvailable} />
            </div>
          </HeaderShell>
          <PreviewStylesProvider css={previewCss}>{children}</PreviewStylesProvider>
          <SiteFooter />
          <SmoothScroll />
          <Analytics />
        </SiteSoundProvider>
      </body>
    </html>
  );
}
