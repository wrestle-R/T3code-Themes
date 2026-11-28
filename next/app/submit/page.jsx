import { SubmitTheme } from './submit-theme';
import { AsciiField } from '../components/ascii-field';
import { githubSession, githubSignInAvailable } from '../lib/github-auth';
import { cn, container, eyebrow } from '../lib/cn';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Submit a theme',
  description: 'Submit your T3 Code theme JSON for review.',
};

export default async function SubmitPage() {
  const session = await githubSession();
  const intro = (
    <header className="submit-intro shrink-0">
      <p className={eyebrow}>Share</p>
      <h1 className="mt-1.5 text-[32px] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[42px]">Submit a <span className="pixel-word">theme</span></h1>
      <p className="mt-2 max-w-md text-[15px] text-muted">{session ? 'Paste or upload your theme JSON to submit it for review.' : githubSignInAvailable ? 'Sign in with GitHub to submit a theme.' : 'Add your theme to the collection with a pull request.'}</p>
    </header>
  );
  return (
    <main id="main" className={cn(container, 'submit-page relative isolate pb-12 pt-8 lg:flex lg:h-[calc(100dvh-var(--header-h))] lg:min-h-[560px] lg:flex-col lg:pb-6 lg:pt-8')}>
      {/* Behind the page: a dot grid, a drifting ASCII field and a soft glow, like the collection. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle,var(--line-strong)_1px,transparent_1.5px)] bg-[length:24px_24px] opacity-50 [mask-image:radial-gradient(ellipse_80%_70%_at_50%_40%,#000,transparent)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_45%_40%_at_22%_30%,color-mix(in_srgb,var(--ascii-violet)_10%,transparent),transparent_70%),radial-gradient(ellipse_40%_45%_at_80%_80%,color-mix(in_srgb,var(--ascii-blue)_9%,transparent),transparent_70%)]" />
        <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,#000_30%,#000_80%,transparent)]">
          <AsciiField variant="ambient" className="block size-full" />
        </div>
      </div>
      {/* On desktop the page fits one screen, like the studio: the panels share the full height. */}
      <SubmitTheme session={session} canSignIn={githubSignInAvailable} intro={intro} />
    </main>
  );
}
