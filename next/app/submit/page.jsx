import { SubmitTheme } from './submit-theme';
import { githubSession, githubSignInAvailable } from '../lib/github-auth';
import { cn, container, eyebrow } from '../lib/cn';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Submit a theme',
  description: 'Submit your T3 Code theme JSON for review.',
};

export default async function SubmitPage() {
  const session = await githubSession();
  return (
    <main id="main" className={cn(container, 'submit-page pb-12 pt-8 lg:flex lg:h-[calc(100dvh-var(--header-h))] lg:min-h-[560px] lg:flex-col lg:pb-5 lg:pt-6')}>
      {/* On desktop the page fits one screen, like the studio: the panels share the height left under the title. */}
      <header className="submit-intro mb-4 max-w-2xl shrink-0">
        <p className={eyebrow}>Share</p>
        <h1 className="mt-1 text-[30px] font-semibold leading-[1.05] tracking-[-0.045em] sm:text-[36px]">Submit a <span className="pixel-word">theme</span></h1>
        <p className="mt-1.5 text-[15px] text-muted">{session ? 'Paste or upload your theme JSON to submit it for review.' : githubSignInAvailable ? 'Sign in with GitHub to submit a theme.' : 'Add your theme to the collection with a pull request.'}</p>
      </header>
      <div className="lg:min-h-0 lg:flex-1"><SubmitTheme session={session} canSignIn={githubSignInAvailable} /></div>
    </main>
  );
}
