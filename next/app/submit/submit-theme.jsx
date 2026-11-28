'use client';

import { ArrowUpRight01Icon, GitPullRequestIcon } from '@hugeicons/core-free-icons';
import { Icon } from '../components/glyph';
import { signIn } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { prepareThemePackage, submissionMaxBytes } from '../lib/theme-format.mjs';
import { button, cn, field } from '../lib/cn';
import { JsonEditor } from './json-editor';

const labelClass = 'grid gap-1.5 text-[13px] font-medium text-ink-2';

const contributor = { name: 'Contributor', github: 'contributor' };
const empty = { sourceMode: 'paste', source: '', fileSource: '', fileName: '', description: '', tags: '', website: '' };

export function SubmitTheme({ session, canSignIn }) {
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState('');
  const [pullRequest, setPullRequest] = useState('');
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const draftKey = session ? 'theme-submission:' + session.githubId : '';

  useEffect(() => {
    if (!draftKey) return;
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (!saved) return;
      const { resume, ...previous } = JSON.parse(saved);
      const restored = { ...empty, ...previous };
      setDraft(restored);
      if (resume && session.canSubmit) {
        sessionStorage.setItem(draftKey, JSON.stringify(restored));
        submitDraft(restored);
      }
    } catch {
      // The form also works without a saved draft.
    }
  }, [draftKey, session?.canSubmit]);

  function update(fields) {
    setDraft(current => ({ ...current, ...fields }));
    setError('');
    setPullRequest('');
    setPermissionRequired(false);
  }

  async function loadFile(file) {
    if (!file) return;
    if (file.size > submissionMaxBytes) {
      setError('Choose a JSON file under 250 KB.');
      return;
    }
    try {
      update({ fileSource: await file.text(), fileName: file.name });
    } catch {
      setError('Could not read the file. Try pasting the JSON.');
    }
  }

  async function authorize() {
    setError('');
    setBusy(true);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ ...draft, resume: true }));
      await signIn('github', { callbackUrl: '/submit' }, { scope: 'read:user public_repo' });
    } catch {
      setError('Could not save the draft or connect to GitHub. Try again.');
      setBusy(false);
    }
  }

  async function submitDraft(current) {
    setError('');
    setPermissionRequired(false);
    const fields = {
      source: current.sourceMode === 'upload' ? current.fileSource : current.source,
      description: current.description.trim(),
      tags: current.tags.split(',').map(tag => tag.trim()).filter(Boolean),
      website: current.website.trim(),
    };
    if (!fields.source.trim()) {
      setError(current.sourceMode === 'upload' ? 'Choose or drop a JSON file.' : 'Paste your theme JSON.');
      return;
    }
    try {
      prepareThemePackage(fields, contributor);
    } catch (validation) {
      setError(validation.message);
      return;
    }

    setBusy(true);
    try {
      const send = () => fetch('/api/theme-submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      let response = await send();
      for (let attempt = 0; response.status === 202 && attempt < 2; attempt++) {
        await response.body?.cancel();
        await new Promise(resolve => setTimeout(resolve, 1200));
        response = await send();
      }
      const result = await response.json();
      if (result.needsPermission) setPermissionRequired(true);
      else if (result.pullRequest) {
        setPullRequest(result.pullRequest);
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          // The pull request is already open.
        }
      } else setError(result.error);
    } catch {
      setError('Could not submit the theme. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!session) return (
    <div className="submit-layout grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,1fr)]">
      <div className="grid gap-4">
        {canSignIn ? (
          <div className="grid justify-items-start gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
            <span className="grid size-10 place-items-center rounded-xl bg-ink text-bg"><Icon icon={GitPullRequestIcon} size={18} /></span>
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em]">Your theme, one pull request away</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">Sign in, paste your JSON and the gallery opens the pull request from your account. Nothing is published until it’s reviewed.</p>
            </div>
            <button type="button" className={button({ variant: 'primary', className: 'rounded-full' })} onClick={() => signIn('github', { callbackUrl: '/submit' })}>
              Continue with GitHub
            </button>
          </div>
        ) : (
          <div className="grid justify-items-start gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
            <span className="grid size-10 place-items-center rounded-xl bg-ink text-bg"><Icon icon={GitPullRequestIcon} size={18} /></span>
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em]">Open a pull request</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">Sign-in isn’t set up here, so add your theme the manual way. It takes a minute.</p>
            </div>
            <ol className="grid w-full gap-2.5 text-sm text-ink-2">
              {[
                'Wrap your T3 Code theme in the package format on the right.',
                <>Save it as <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[12px]">next/community/&lt;slug&gt;.json</code>, with the slug matching the theme ID.</>,
                'Open a pull request. GitHub Actions checks the package and the gallery picks it up automatically.',
              ].map((step, index) => (
                <li key={index} className="flex gap-3 rounded-xl border border-line bg-surface-2/50 p-3.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 font-mono text-[11px] text-ink">{index + 1}</span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
            <a className={button({ variant: 'primary', className: 'rounded-full' })} href="https://github.com/wrestle-R/T3code-Themes/new/main/next/community?filename=your-theme.json">
              Add a file on GitHub <Icon icon={ArrowUpRight01Icon} size={15} />
            </a>
          </div>
        )}
        <LintCard />
        <Checklist />
      </div>
      <PackageTemplate />
    </div>
  );

  return (
    <div className="submit-layout grid items-start gap-6 md:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
      <form className="submit-form grid gap-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7" onSubmit={event => {
        event.preventDefault();
        submitDraft(draft);
      }}>
        <fieldset className="submit-source m-0 grid min-w-0 gap-2.5 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink-2">Theme JSON</legend>
          <div className="relative flex w-fit gap-0.5 rounded-[10px] border border-line bg-surface-2 p-0.5">
            {[['paste', 'Paste JSON'], ['upload', 'Upload file']].map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={draft.sourceMode === mode} onClick={() => update({ sourceMode: mode })}
                className={cn('relative h-8 rounded-lg px-3 text-[13px] font-medium transition-[color,transform] duration-150 ease-out-strong active:scale-[.97]', draft.sourceMode === mode ? 'text-ink' : 'text-muted hover:text-ink')}>
                {draft.sourceMode === mode && <motion.span layoutId="source-pill" aria-hidden="true" transition={{ type: 'spring', duration: 0.3, bounce: 0.12 }}
                  className="absolute inset-0 rounded-lg border border-line bg-surface shadow-[0_1px_2px_#0000001a]" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
          {draft.sourceMode === 'paste' ? (
            <JsonEditor value={draft.source} onChange={source => update({ source })} name="source" required rows={12}
              placeholder="Paste your T3 Code theme JSON here" />
          ) : (
            <div className="submit-drop flex flex-wrap items-center gap-3 rounded-[12px] border border-dashed border-line-strong bg-surface-2 p-5 text-sm text-muted [overflow-wrap:anywhere] focus-within:border-accent"
              onDragOver={event => event.preventDefault()} onDrop={event => {
                event.preventDefault();
                loadFile(event.dataTransfer.files[0]);
              }}>
              <label className={button({ size: 'sm', className: 'open-theme cursor-pointer' })}>
                Choose JSON file
                <input className="sr-only" type="file" accept=".json,application/json" onChange={event => {
                  loadFile(event.target.files[0]);
                  event.target.value = '';
                }} />
              </label>
              <span role="status" className="font-mono text-xs">{draft.fileName || 'or drop it here'}</span>
            </div>
          )}
        </fieldset>
        <label className={labelClass}>Description<textarea name="description" rows={3} required maxLength={180}
          value={draft.description} onChange={event => update({ description: event.target.value })}
          className={cn(field, 'resize-y py-2.5 font-normal')} /></label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className={labelClass}>Tags<input name="tags" required maxLength={130} placeholder="Animated, Pixel art"
            value={draft.tags} onChange={event => update({ tags: event.target.value })} className={cn(field, 'h-10 font-normal')} /></label>
          <label className={labelClass}><span>Personal website <small className="font-normal text-faint">(optional)</small></span>
            <input name="website" type="url" maxLength={200} value={draft.website}
              onChange={event => update({ website: event.target.value })} className={cn(field, 'h-10 font-normal')} />
          </label>
        </div>
        {error && <p role="alert" className="rounded-[10px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-600 dark:text-red-300">{error}</p>}
        {permissionRequired && (
          <div className="submit-permission grid justify-items-start gap-3 rounded-[12px] border border-line bg-surface-2 p-4">
            <p className="submit-note text-[13px] text-muted">GitHub asks for public repository access so the gallery can open a pull request as you. Your draft will be here when you return.</p>
            <button type="button" className={button({ size: 'sm', className: 'open-theme' })} disabled={busy} onClick={authorize}>Authorize GitHub and submit</button>
          </div>
        )}
        <div className="submit-actions flex flex-wrap gap-2">
          {pullRequest ? (
            <a className={button({ variant: 'primary', className: 'download rounded-full' })} href={pullRequest}>View pull request <Icon icon={ArrowUpRight01Icon} size={15} aria-hidden="true" /></a>
          ) : (
            <button type="submit" className={button({ variant: 'primary', className: 'download rounded-full' })} disabled={busy || permissionRequired}>
              {busy ? 'Working…' : 'Validate and open pull request'}
            </button>
          )}
        </div>
      </form>
      <aside className="submit-pr grid justify-items-start gap-3 rounded-2xl border border-line bg-surface-2/60 p-5 sm:p-7">
        <span className="grid size-9 place-items-center rounded-[10px] border border-line bg-surface text-ink-2"><Icon icon={GitPullRequestIcon} size={17} aria-hidden="true" /></span>
        <h2 className="text-base font-semibold tracking-[-0.02em]">Theme review</h2>
        <p className="text-[13.5px] leading-relaxed text-muted">The form checks your JSON before opening a pull request under your GitHub account. GitHub Actions then tests the gallery and studio downloads.</p>
        <p className="text-[13.5px] leading-relaxed text-muted">Plain color-only themes are discouraged. A little motion goes a long way.</p>
        <a className="group mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink" href="https://github.com/wrestle-R/T3code-Themes/blob/main/CONTRIBUTING.md">
          Read the contribution guide <Icon icon={ArrowUpRight01Icon} size={14} aria-hidden="true" className="transition-transform duration-200 ease-out-strong group-hover:-translate-y-px group-hover:translate-x-px" />
        </a>
      </aside>
    </div>
  );
}

const template = `{
  "author": { "name": "Your Name", "github": "your-handle" },
  "description": "A plum workspace with a slow pulse around the composer.",
  "tags": ["Animated", "Dark"],
  "theme": {
    "version": 1,
    "id": "plum-workspace",
    "name": "Plum workspace",
    "appearance": "dark",
    "canvas": "#19151c",
    "accent": "#dbacf6",
    "css": "@keyframes glow { 50% { box-shadow: 0 0 12px #dbacf655; } }"
  }
}`;

function PackageTemplate() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(template);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex h-11 items-center justify-between border-b border-line pl-4 pr-1.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">plum-workspace.json</span>
        <button type="button" onClick={copy} className={button({ variant: 'ghost', size: 'sm', className: 'h-8 rounded-lg font-mono text-xs' })}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words p-4 font-mono text-[12.5px] leading-relaxed text-ink-2 [scrollbar-width:none]"><code>{template}</code></pre>
    </div>
  );
}

function Checklist() {
  const items = [
    ['Give it motion', 'Plain color-only themes are discouraged. Even one small animated detail helps.'],
    ['One look per agent', 'If you animate characters, give Claude, OpenAI, Gemini and OpenCode their own.'],
    ['Keep it small', 'Under 250 KB, CSS up to 100,000 characters, assets as data URLs.'],
    ['Tag it', '1–5 tags of up to 24 characters, plus a short description.'],
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface/70 p-5 backdrop-blur-sm sm:p-6">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Before you submit</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map(([title, body]) => (
          <li key={title} className="flex gap-2.5">
            <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
            <span><strong className="block text-[13.5px] font-semibold text-ink">{title}</strong><span className="text-[13px] leading-relaxed text-muted">{body}</span></span>
          </li>
        ))}
      </ul>
      <a className="group mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink" href="https://github.com/wrestle-R/T3code-Themes/blob/main/CONTRIBUTING.md">
        Read the contribution guide <Icon icon={ArrowUpRight01Icon} size={14} className="transition-transform duration-200 ease-out-strong group-hover:-translate-y-px group-hover:translate-x-px" />
      </a>
    </div>
  );
}

function LintCard() {
  const [source, setSource] = useState('');
  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div>
        <h2 className="text-base font-semibold tracking-[-0.02em]">Check your JSON</h2>
        <p className="mt-1 text-[13px] text-muted">Paste a theme or a full package to catch problems before you open the pull request.</p>
      </div>
      <JsonEditor value={source} onChange={setSource} label="JSON to check" rows={10} placeholder="Paste your theme or package JSON here" />
    </div>
  );
}
