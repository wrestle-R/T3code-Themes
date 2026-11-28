'use client';

import { ArrowUpRight01Icon, GitPullRequestIcon } from '@hugeicons/core-free-icons';
import { Icon } from '../components/glyph';
import { signIn } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { prepareThemePackage, submissionMaxBytes } from '../lib/theme-format.mjs';
import { button, cn, field } from '../lib/cn';
import { JsonEditor, highlightJson } from './json-editor';

const labelClass = 'grid gap-1.5 text-[13px] font-medium text-ink-2';

const contributor = { name: 'Contributor', github: 'contributor' };
const empty = { sourceMode: 'paste', source: '', fileSource: '', fileName: '', description: '', tags: '', website: '' };

export function SubmitTheme({ session, canSignIn, intro }) {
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
    <div className="submit-layout grid gap-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:gap-10">
      <div className="flex min-w-0 flex-col gap-6 lg:min-h-0 lg:overflow-auto lg:[scrollbar-width:none]">
        {intro}
        {canSignIn ? (
          <div className="grid justify-items-start gap-4">
            <p className="max-w-md text-sm leading-relaxed text-ink-2">Sign in, paste your JSON and the gallery opens the pull request from your account. Nothing is published until it’s reviewed.</p>
            <button type="button" className={button({ variant: 'primary', className: 'rounded-full pl-4 pr-5' })} onClick={() => signIn('github', { callbackUrl: '/submit' })}>
              <Icon icon={GitPullRequestIcon} size={16} /> Continue with GitHub
            </button>
          </div>
        ) : (
          <div className="grid justify-items-start gap-5">
            <ol className="relative grid gap-4 text-sm text-ink-2">
              <span aria-hidden="true" className="absolute bottom-3 left-[11.5px] top-3 w-px bg-line-strong" />
              {[
                ['Wrap it', 'Put your theme in the package format, like the example.'],
                ['Save it', <>As <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[12px] text-ink">next/community/&lt;slug&gt;.json</code>.</>],
                ['Open a pull request', 'Actions checks it, then the gallery picks it up.'],
              ].map(([title, body], index) => (
                <li key={index} className="relative flex gap-3.5">
                  <span className="relative grid size-6 shrink-0 place-items-center rounded-full border border-line-strong bg-bg font-mono text-[11px] text-ink">{index + 1}</span>
                  <span className="pt-0.5 leading-relaxed"><strong className="block font-semibold text-ink">{title}</strong><span className="text-muted">{body}</span></span>
                </li>
              ))}
            </ol>
            <a className={button({ variant: 'primary', className: 'rounded-full pl-4 pr-5' })} href="https://github.com/wrestle-R/T3code-Themes/new/main/next/community?filename=your-theme.json">
              <Icon icon={GitPullRequestIcon} size={16} /> Add a file on GitHub <Icon icon={ArrowUpRight01Icon} size={15} className="-mr-1 text-bg/60" />
            </a>
          </div>
        )}
        <Checklist className="lg:mt-auto" />
      </div>
      <JsonWorkbench />
    </div>
  );

  return (
    <>
    <div className="mb-6">{intro}</div>
    <form className="submit-layout submit-form grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]" onSubmit={event => {
      event.preventDefault();
      submitDraft(draft);
    }}>
      <fieldset className="submit-source m-0 flex min-w-0 flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5 lg:min-h-0">
        <legend className="sr-only">Theme JSON</legend>
        <div className="flex items-center justify-between gap-3">
          <span aria-hidden="true" className="text-[13px] font-medium text-ink-2">Theme JSON</span>
          <div className="relative flex w-fit gap-0.5 rounded-[10px] border border-line bg-surface-2 p-0.5">
            {[['paste', 'Paste JSON'], ['upload', 'Upload file']].map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={draft.sourceMode === mode} onClick={() => update({ sourceMode: mode })}
                className={cn('relative h-7 rounded-lg px-3 text-[13px] font-medium transition-[color,transform] duration-150 ease-out-strong active:scale-[.97]', draft.sourceMode === mode ? 'text-ink' : 'text-muted hover:text-ink')}>
                {draft.sourceMode === mode && <motion.span layoutId="source-pill" aria-hidden="true" transition={{ type: 'spring', duration: 0.3, bounce: 0.12 }}
                  className="absolute inset-0 rounded-lg border border-line bg-surface shadow-[0_1px_2px_#0000001a]" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>
        {draft.sourceMode === 'paste' ? (
          <JsonEditor value={draft.source} onChange={source => update({ source })} name="source" required rows={10} fill className="lg:flex-1"
            placeholder="Paste your T3 Code theme JSON here" />
        ) : (
          <div className="submit-drop flex flex-wrap items-center justify-center gap-3 rounded-[12px] border border-dashed border-line-strong bg-surface-2 p-5 text-sm text-muted [overflow-wrap:anywhere] focus-within:border-accent lg:flex-1"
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
      <div className="grid content-start gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5 lg:min-h-0 lg:overflow-auto">
        <label className={labelClass}>Description<textarea name="description" rows={3} required maxLength={180}
          value={draft.description} onChange={event => update({ description: event.target.value })}
          className={cn(field, 'resize-none py-2.5 font-normal')} /></label>
        <label className={labelClass}>Tags<input name="tags" required maxLength={130} placeholder="Animated, Pixel art"
          value={draft.tags} onChange={event => update({ tags: event.target.value })} className={cn(field, 'h-10 font-normal')} /></label>
        <label className={labelClass}><span>Personal website <small className="font-normal text-faint">(optional)</small></span>
          <input name="website" type="url" maxLength={200} value={draft.website}
            onChange={event => update({ website: event.target.value })} className={cn(field, 'h-10 font-normal')} />
        </label>
        {error && <p role="alert" className="rounded-[10px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-600 dark:text-red-300">{error}</p>}
        {permissionRequired && (
          <div className="submit-permission grid justify-items-start gap-3 rounded-[12px] border border-line bg-surface-2 p-4">
            <p className="submit-note text-[13px] text-muted">GitHub asks for public repository access so the gallery can open a pull request as you. Your draft will be here when you return.</p>
            <button type="button" className={button({ size: 'sm', className: 'open-theme' })} disabled={busy} onClick={authorize}>Authorize GitHub and submit</button>
          </div>
        )}
        <div className="submit-actions flex flex-wrap gap-2">
          {pullRequest ? (
            <a className={button({ variant: 'primary', className: 'download w-full rounded-full' })} href={pullRequest}>View pull request <Icon icon={ArrowUpRight01Icon} size={15} aria-hidden="true" /></a>
          ) : (
            <button type="submit" className={button({ variant: 'primary', className: 'download w-full rounded-full' })} disabled={busy || permissionRequired}>
              {busy ? 'Working…' : 'Validate and open pull request'}
            </button>
          )}
        </div>
        <p className="submit-pr border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
          This opens a pull request under your GitHub account, then GitHub Actions tests the gallery and studio downloads. Plain color-only themes are discouraged; a little motion goes a long way.{' '}
          <a className="font-medium text-ink-2 underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink" href="https://github.com/wrestle-R/T3code-Themes/blob/main/CONTRIBUTING.md">Contribution guide</a>
        </p>
      </div>
    </form>
    </>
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

/** One panel for the JSON: check yours as you type, or copy the example package. */
function JsonWorkbench() {
  const [tab, setTab] = useState('check');
  const [source, setSource] = useState('');
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(template);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  }
  return (
    <div className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-line bg-surface/85 shadow-card backdrop-blur-md lg:min-h-0">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line pl-2 pr-1.5">
        <div role="tablist" aria-label="JSON" className="relative flex gap-0.5">
          {[['check', 'Check your JSON'], ['example', 'Example package']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cn('relative h-8 rounded-lg px-3 text-[13px] font-medium transition-[color,transform] duration-150 ease-out-strong active:scale-[.97]', tab === id ? 'text-ink' : 'text-muted hover:text-ink')}>
              {tab === id && <motion.span layoutId="json-tab" aria-hidden="true" transition={{ type: 'spring', duration: 0.3, bounce: 0.12 }}
                className="absolute inset-0 rounded-lg bg-surface-2" />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        {tab === 'example' && (
          <button type="button" onClick={copy} className={button({ variant: 'ghost', size: 'sm', className: 'h-8 rounded-lg font-mono text-xs' })}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
      {tab === 'check' ? (
        <div className="relative flex min-h-0 flex-1 flex-col p-3">
          <JsonEditor value={source} onChange={setSource} label="JSON to check" rows={10} fill className="flex-1" placeholder="" />
          {!source && (
            <div className="pointer-events-none absolute left-[56px] right-3 top-3 bottom-[52px] grid place-items-center px-4 text-center">
              <div className="grid justify-items-center gap-3">
                <span className="font-mono text-[13px] leading-relaxed text-faint">{'{ paste a theme or a package }'}</span>
                <p className="max-w-xs text-[13px] text-muted">Problems show up as you type: bad colors, unknown roles, size, no motion.</p>
                <button type="button" onClick={() => setSource(template + '\n')} className={button({ size: 'sm', className: 'pointer-events-auto rounded-full' })}>Load the example</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[12.5px] leading-relaxed text-ink-2 [scrollbar-width:thin]"><code>{highlightJson(template)}</code></pre>
      )}
    </div>
  );
}

function Checklist({ className }) {
  const items = [
    ['Give it motion', 'color-only themes are discouraged'],
    ['One look per agent', 'Claude, OpenAI, Gemini and OpenCode'],
    ['Keep it small', 'under 250 KB, assets as data URLs'],
    ['Tag it', '1–5 tags and a short description'],
  ];
  return (
    <div className={cn('rounded-2xl border border-line bg-surface/60 p-5 backdrop-blur-md', className)}>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Before you submit</p>
      <ul className="mt-3 grid gap-2">
        {items.map(([title, body]) => (
          <li key={title} className="flex items-baseline gap-2.5 text-[13px] leading-snug">
            <span aria-hidden="true" className="size-1.5 shrink-0 -translate-y-px rounded-full bg-accent" />
            <span><strong className="font-semibold text-ink">{title}</strong> <span className="text-muted">— {body}</span></span>
          </li>
        ))}
      </ul>
      <a className="group mt-3.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink" href="https://github.com/wrestle-R/T3code-Themes/blob/main/CONTRIBUTING.md">
        Read the contribution guide <Icon icon={ArrowUpRight01Icon} size={14} className="transition-transform duration-200 ease-out-strong group-hover:-translate-y-px group-hover:translate-x-px" />
      </a>
    </div>
  );
}
