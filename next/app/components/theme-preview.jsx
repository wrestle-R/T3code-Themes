'use client';

import { StudioPond } from './studio-pond';
import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, ChevronRight, FilePen, FileText, FolderGit2, GitBranch, Minimize2, PanelLeft, Paperclip, Search, Square, SquarePen, Terminal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { previewColors } from '../lib/preview-colors';
import { themeCssVariables } from '../lib/t3-palette.mjs';
import { minecraftMobs, modelOptions, models, themes } from '../themes';
import { GlideSelect } from './glide-select';
import { previewThreads } from './preview-threads';
import { AppearanceControl } from './ui';
import { PreviewStyles } from './preview-styles';
import { useSiteSound } from './site-sound';


const icons = { Claude: 'text-[#d97757]', Gemini: 'text-[#5b87bf]' };
const emptyAgents = [];
const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'";
const frameSource = '<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy + '"><title>Theme preview</title></head><body id="preview-root"></body></html>';


export function useTheme(source, initialConfig) {
  const [result, setResult] = useState({ config: initialConfig || null, error: false });

  useEffect(() => {
    if (initialConfig) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(source, { signal: controller.signal });
        if (!response.ok) throw new Error(`Theme request returned ${response.status}`);
        const config = await response.json();
        setResult({ config, error: false });
      } catch {
        if (!controller.signal.aborted) setResult({ config: null, error: true });
      }
    }

    load();
    return () => controller.abort();
  }, [source, initialConfig]);

  return result;
}

// Provider marks as T3 Code renders them: Claude and Gemini by brand color, OpenCode by its logo.
function ProviderMark({ provider }) {
  if (provider === 'OpenCode') {
    return <svg viewBox="0 0 32 40" width="12" height="15" aria-hidden="true" data-provider-kind="opencode"><path fill="currentColor" d="M24 8H8V32H24V8ZM32 40H0V0H32V40Z" /></svg>;
  }
  if (provider === 'OpenAI') {
    return <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" data-provider-kind="openai"><path fill="currentColor" d="M12 3.2a4.6 4.6 0 0 1 4.3 3 4.6 4.6 0 0 1 3.6 6.4 4.6 4.6 0 0 1-3.8 6.9 4.6 4.6 0 0 1-8.2.3 4.6 4.6 0 0 1-3.7-6.6A4.6 4.6 0 0 1 8 6.1a4.6 4.6 0 0 1 4-2.9Zm0 4.1-3.6 2.1v4.2l3.6 2.1 3.6-2.1V9.4Z" /></svg>;
  }
  return <span className={icons[provider]} data-provider-kind={provider.toLowerCase()} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="14" height="14">{provider === 'Gemini'
      ? <path fill="currentColor" d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10Z" />
      : <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />}</svg>
  </span>;
}

function School({ agents }) {
  const running = agents.filter(agent => agent.running).length;
  const done = agents.length - running;
  const summary = [running && `${running} working`, done && `${done} done`].filter(Boolean).join(' · ');
  const label = `${agents.length} ${agents.length === 1 ? 'subagent' : 'subagents'}`;

  return (
    <div data-timeline-row-kind="event" className="preview-event-row">
      <div className="studio-group" data-slot="collapsible" data-subagent-group="">
        <button type="button" tabIndex={-1} data-slot="collapsible-trigger" aria-expanded="true" aria-description={summary} aria-label={label}
          className={running ? 'is-active' : undefined}>
          <span aria-hidden="true" className="subagent-avatars">
            {agents.slice(0, 3).map((agent, slot) => (
              <span key={slot} className="subagent-avatar"><ProviderMark provider={agent.provider} /></span>
            ))}
          </span>
          <span className="subagent-label">
            <span className="subagent-title">{label}</span>
            <span className={running ? 'subagent-status text-info' : 'subagent-status'}>{summary}</span>
          </span>
          <span className="subagent-time" aria-hidden="true">{running ? '0:37' : '1:12'}</span>
          <svg className="subagent-chevron" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <div data-slot="collapsible-panel" hidden>
          {agents.map((agent, slot) => (
            <div key={slot} data-v2-item-type="subagent" aria-description={agent.running ? 'Running' : 'Completed'}>
              <span aria-hidden="true">
                <span className={icons[agent.provider]} data-provider-kind={agent.provider.toLowerCase()} />
                <span className={agent.running ? 'bg-info' : 'bg-success'} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const workIcons = { command: Terminal, read: FileText, search: Search, edit: FilePen };

function WorkLog({ time, steps }) {
  const [open, setOpen] = useState(true);
  return (
    <div data-timeline-row-kind="work" className="preview-work-row">
      <button type="button" className="preview-work-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <ChevronRight size={13} aria-hidden="true" className="preview-work-chevron" /> Worked for {time}
      </button>
      {open && <ul className="preview-work-steps">
        {steps.map((step, index) => {
          const Glyph = workIcons[step.kind];
          return (
            <li key={index} data-work-kind={step.kind}>
              <Glyph size={13} aria-hidden="true" />
              {step.kind === 'command' ? <code>{step.text}</code> : <span>{step.text}</span>}
              {step.add != null && <span className="diff-counts"><span className="text-diff-addition-foreground">+{step.add}</span> <span className="text-diff-deletion-foreground">−{step.del}</span></span>}
              {step.note && <span className="preview-work-note">{step.note}</span>}
            </li>
          );
        })}
      </ul>}
    </div>
  );
}

function Turns({ thread }) {
  return thread.turns.map((turn, index) => {
    const id = thread.id + '-' + index;
    if (turn.role === 'user') return (
      <div key={id} data-timeline-row-kind="message" data-message-role="user" data-message-id={id} className="preview-user-row">
        <div className="preview-user-group">
          <div data-user-message-bubble=""><div className="chat-markdown user-message-markdown"><p>{turn.text}</p></div></div>
        </div>
      </div>
    );
    if (turn.role === 'work') return <WorkLog key={id} time={turn.time} steps={turn.steps} />;
    return (
      <div key={id} data-timeline-row-kind="message" data-message-role="assistant" data-message-id={id} className="preview-assistant-row">
        <div className="chat-markdown">{turn.body}</div>
      </div>
    );
  });
}

// The composer's model picker. It opens a menu above the composer, like T3 Code's.
function ModelPicker({ parent, label, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(null);
  const box = useRef(null);
  const [provider, defaultModel = models[parent.split('|')[0]]] = parent.split('|');
  const model = label || defaultModel;

  useEffect(() => {
    if (!open) return;
    const doc = box.current?.ownerDocument;
    const close = event => { if (!box.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    doc?.addEventListener('pointerdown', close);
    doc?.addEventListener('keydown', escape);
    return () => { doc?.removeEventListener('pointerdown', close); doc?.removeEventListener('keydown', escape); };
  }, [open]);

  return (
    <span className="preview-model" ref={box}>
      <button type="button" className="composer-picker" data-chat-provider-model-picker="true" aria-label={`${provider} ${model}`} aria-haspopup="menu" aria-expanded={open}
        disabled={!onChange} onClick={() => setOpen(value => !value)}>
        <span data-chat-provider-model-picker-icon="" aria-hidden="true"><ProviderMark provider={provider} /></span>
        <span data-chat-provider-model-picker-label="true">{model}</span>
        {onChange && <ChevronDown size={13} aria-hidden="true" className="preview-model-chevron" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" aria-label="Model" className="preview-model-menu" onPointerLeave={() => setHovered(null)}
            initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.97, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.6 }}>
            {options.map(group => (
              <div key={group.group} role="group" aria-label={group.group}>
                <p className="preview-model-group">{group.group}</p>
                {group.options.map(option => {
                  const [optionProvider] = option.value.split('|');
                  const active = option.value === parent;
                  return (
                    <button key={option.value} type="button" role="menuitemradio" aria-checked={active} className="preview-model-item"
                      onPointerEnter={() => setHovered(option.value)} onFocus={() => setHovered(option.value)}
                      onClick={() => { setOpen(false); onChange(option.value); }}>
                      {(hovered ?? parent) === option.value && <motion.span layoutId="preview-model-pill" className="preview-model-pill" transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.6 }} />}
                      <span className="preview-model-icon"><ProviderMark provider={optionProvider} /></span>
                      <span className="preview-model-label">{option.label}</span>
                      {active && <Check size={13} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

function PreviewConversation({ slug, parent, onParentChange, modelChoices, agents, thread, onThread, sidebarOpen, onSidebar, activity, reasoning, mob, onMobChange, studio }) {
  const isMinecraft = slug === 'minecraft';
  const conversation = thread !== 'new';
  const current = previewThreads.find(item => item.id === thread);
  const [provider, model = models[provider]] = parent.split('|');
  const pickerLabel = reasoning ? `${model.replace(/ (?:low|medium|high|max)$/i, '')}, ${reasoning}` : model;
  const working = activity === 'Coding' || activity === 'Reasoning';
  const status = { Idle: 'Settled', Coding: 'Working 37s', Reasoning: 'Thinking', Approval: 'Needs approval', Error: 'Tool failed', Background: 'Other thread working' };
  const title = current ? current.title : 'New thread';
  const showTimeline = conversation || agents.length > 0;

  const canvas = (
    <div data-chat-canvas="" data-chat-workspace-drop-target="true" className="preview-canvas" data-mc-activity={isMinecraft ? activity : undefined}>
      <div className="demo" data-workspace-area="conversation" role="region" aria-label="Conversation">
        {slug === 'new-koi-pond' && <StudioPond parent={parent} agents={agents} />}
        <div className="chat-canvas" data-assistant-citation-viewport="true">
          {showTimeline && <div className="messages-timeline-scroll preview-messages" aria-label={conversation ? title : 'Subagents'} tabIndex={0}>
            <div className="messages-timeline-row-frame">
              <div className="chat-content-lane" data-timeline-root="true" key={thread}>
                {current && <Turns thread={current} />}
                {agents.length > 0 && <School agents={agents} />}
              </div>
            </div>
          </div>}
        </div>
      </div>
      <div className="preview-composer" data-workspace-area="composer" data-chat-composer-overlay="true">
        <div className="composer-spacer" aria-hidden="true" />
        <div className="chat-composer-lane">
          <div className="new-thread" data-chat-composer-stack="true">
            {!conversation && <h1 className="preview-hero">What should we build?</h1>}
            <div data-slot="composer-shell">
              <div data-slot="composer-host">
                <form data-chat-composer-form="true" onSubmit={event => event.preventDefault()}>
                  <div className="composer" data-chat-composer-main-surface="true">
                    <div data-chat-composer-surface="true" data-chat-composer-mobile-collapsed="false">
                      <div data-chat-composer-body="true" className="composer-body">{conversation ? 'Ask for follow-up changes' : 'Ask anything. @ files, $ skills, / commands'}</div>
                      <div className="composer-tools" data-chat-composer-footer="true">
                        <span className="composer-attach" aria-hidden="true"><Paperclip size={15} /></span>
                        <div className="composer-actions" data-chat-composer-actions="right">
                          <div data-chat-composer-controls="footer" data-chat-composer-footer-controls="true">
                            {onMobChange && <select className="mob-select" aria-label="Mob buddy" value={mob} onChange={event => onMobChange(event.target.value)}>
                              <option value="auto">Match model</option>
                              {Object.entries(minecraftMobs).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>}
                            <ModelPicker parent={parent} label={pickerLabel} options={modelChoices} onChange={onParentChange} />
                          </div>
                          <span className="submit" aria-hidden="true">
                            {isMinecraft && working ? <Square size={10} fill="currentColor" /> : <ArrowUp size={14} strokeWidth={1.8} />}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </form>
              </div>
            </div>
            <div className="checkout" data-slot="composer-context-strip">
              {isMinecraft
                ? <span className="preview-branch"><GitBranch size={12} aria-hidden="true" /> workbench</span>
                : <>
                  <span className="context-local">Local</span>
                  <span className="context-branch"><GitBranch size={13} aria-hidden="true" /> main</span>
                  <span className="context-access">Supervised</span>
                </>}
              {isMinecraft && <><span data-mc-preview-status="" role={onMobChange ? 'status' : undefined}>{status[activity]}</span>
                {conversation && <span className="diff-counts" aria-label="84 additions, 16 deletions">
                  <span className="text-diff-addition-foreground">+84</span>
                  <span className="text-diff-deletion-foreground">−16</span>
                </span>}</>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (!studio) {
    return <div className="preview-workspace" data-preview-scene={slug} data-preview-conversation={conversation || undefined} data-mc-activity={isMinecraft ? activity : undefined}>{canvas}</div>;
  }

  const row = (id, label, extra) => (
    <li key={id} data-thread-item={id}>
      <button type="button" className={thread === id ? 'preview-thread-card' : 'preview-thread-row'} data-sidebar-row={'thread:' + id}
        aria-current={thread === id ? 'page' : undefined} onClick={() => onThread(id)}>
        <span className="preview-thread-title">{label}</span>{extra}
      </button>
    </li>
  );

  return (
    <div className="preview-shell" data-slot="sidebar-wrapper" data-sidebar-state={sidebarOpen ? 'expanded' : 'collapsed'}>
      <aside className="preview-rail" data-slot="sidebar" data-side="left" data-state={sidebarOpen ? 'expanded' : 'collapsed'} aria-label="Sample sidebar" inert={!sidebarOpen || undefined}>
        <div data-slot="sidebar-container" data-app-sidebar="" data-workspace-area="sidebar">
          <div data-slot="sidebar-inner" data-sidebar="sidebar" className="preview-sidebar-inner">
            <div className="preview-app">
              <span className="preview-app-mark" aria-hidden="true">T3</span><strong>T3 Code</strong>
              <button type="button" className="preview-icon-button" aria-label="Collapse sidebar" data-sidebar="trigger" onClick={() => onSidebar(false)}><PanelLeft size={15} aria-hidden="true" /></button>
            </div>
            <button type="button" className="preview-new-thread" data-sidebar-row="action:new-thread" onClick={() => onThread('new')}>
              <SquarePen size={14} aria-hidden="true" /> New thread
            </button>
            <span className="preview-shelf" data-sidebar-row={working ? 'shelf:working' : 'shelf:settled'}>{working ? 'Working' : 'Recent'}</span>
            <ul className="preview-thread-list">
              {/* A new thread sits at the top of the list as a draft until it has messages. */}
              {[...(thread === 'new' ? [{ id: 'new', title: 'New thread' }] : []), ...previewThreads].map(item => row(item.id, item.title,
                working && item.id === thread ? <span className="text-info-foreground"><svg width="8" height="8" aria-hidden="true"><circle cx="4" cy="4" r="3" fill="currentColor" /></svg> {status[activity]}</span> : null))}
            </ul>
          </div>
        </div>
      </aside>
      <main className="preview-workspace" data-slot="sidebar-inset" data-preview-scene={slug} data-preview-conversation={conversation || undefined}
        data-mc-activity={isMinecraft ? activity : undefined}>
        <div className="preview-column" data-chat-column="">
          <header className="preview-topline" data-chat-header="">
            {!sidebarOpen && <button type="button" className="preview-icon-button preview-open-sidebar" aria-label="Expand sidebar" data-sidebar="trigger" onClick={() => onSidebar(true)}><PanelLeft size={15} aria-hidden="true" /></button>}
            <nav aria-label="Breadcrumb"><ol>
              <li className="preview-crumb-project"><FolderGit2 size={14} aria-hidden="true" /> t3-themes</li>
              <li aria-hidden="true" className="preview-crumb-sep">/</li>
              <li><h2>{title}</h2></li>
            </ol></nav>
          </header>
          {current && <aside className="preview-details" data-thread-details-card="" data-workspace-area="details" aria-label="Thread details">
            <strong>Thread details</strong><span><GitBranch size={13} aria-hidden="true" /> {current.branch}</span><span>{current.changed}</span>
          </aside>}
          {/* T3 Code frames the chat canvas in its own box under the header; themes draw around it. */}
          <div className="preview-chat-frame">{canvas}</div>
        </div>
      </main>
    </div>
  );
}

const sceneOptions = [{ value: 'new', label: 'New thread' }, ...previewThreads.map(thread => ({ value: thread.id, label: thread.title }))];

export function ThemePreview({ slug, theme = themes[slug], config, error, appearance, onAppearanceChange, studio = false, parent = 'OpenAI', onParentChange, modelChoices = modelOptions,
  agents = emptyAgents, activity = 'Idle', reasoning, mob, onMobChange, immersive = false, onExitImmersive }) {
  const previewCss = useContext(PreviewStyles);
  const [frame, setFrame] = useState(null);
  // Virar Fast's train only runs once a thread has messages, so it opens on one.
  const [thread, setThread] = useState(studio && slug === 'virar-fast' ? previewThreads[0].id : 'new');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const preview = useRef(null);
  const { listen } = useSiteSound();
  const iframe = useRef(null);
  const ready = Boolean(previewCss && config && frame);
  const viewport = useRef(null);
  const [scale, setScale] = useState(studio ? 1 : 0.5);

  // Gallery cards draw a desktop-sized window and scale it down, so proportions match the app.
  useEffect(() => {
    if (studio || !viewport.current) return;
    const sized = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / 640)));
    sized.observe(viewport.current);
    return () => sized.disconnect();
  }, [studio]);

  function attachLoadedFrame() {
    const next = iframe.current?.contentDocument;
    if (next?.body?.id === 'preview-root' && next.readyState === 'complete') setFrame(next);
  }

  // The frame can finish loading before React hydrates the page.
  useEffect(attachLoadedFrame, []);

  // clicks in the studio preview stay inside its iframe, so listen there too
  useEffect(() => {
    if (studio && frame) return listen(frame);
  }, [frame, listen, studio]);

  useEffect(() => {
    if (!frame) return;
    frame.documentElement.classList.toggle('dark', appearance === 'dark');
    frame.documentElement.dataset.themeId = slug;
  }, [frame, appearance, slug]);

  useEffect(() => {
    if (!frame) return;

    let visible = !('IntersectionObserver' in window);
    const updatePlayback = () => frame.documentElement.toggleAttribute('data-paused', !visible || document.hidden);
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updatePlayback();
    }) : null;

    observer?.observe(preview.current);
    updatePlayback();
    document.addEventListener('visibilitychange', updatePlayback);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', updatePlayback);
    };
  }, [frame]);

  return (
    <div className={studio ? 'preview flex min-w-0 flex-col min-[900px]:h-full min-[900px]:min-h-0' : 'preview group/preview relative flex min-w-0 flex-col'} data-theme={slug} data-preview-appearance={appearance} aria-busy={!ready && !error} ref={preview}>
      <div className={studio
        ? 'preview-toolbar flex h-[46px] items-center justify-between gap-3 border-b border-line bg-surface pl-3.5 pr-1.5'
        : 'preview-toolbar absolute right-2 top-2 z-10 flex items-center gap-2 rounded-[11px] bg-black/35 p-0.5 opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover/preview:opacity-100 focus-within:opacity-100 max-sm:opacity-100'}>
        {studio ? <div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="flex gap-1.5 max-[420px]:hidden"><i className="size-2.5 rounded-full bg-[#ff5f57]" /><i className="size-2.5 rounded-full bg-[#febc2e]" /><i className="size-2.5 rounded-full bg-[#28c840]" /></span>
          <span className="preview-state flex items-center gap-2 text-xs text-muted"><span className="max-[640px]:sr-only" aria-hidden="true">Scene</span>
            <GlideSelect label="Preview thread" size="sm" value={thread} onChange={setThread} options={sceneOptions} disabled={!ready} triggerClassName="max-w-48" />
          </span></div> : <span className="window-title sr-only">
            <span aria-hidden="true" className={'size-1.5 rounded-full transition-colors duration-300 ' + (ready ? 'bg-emerald-500 shadow-[0_0_0_3px_#10b98126]' : 'bg-faint')} />
            Live preview
          </span>}
        <div className="flex items-center gap-1.5">
        <AppearanceControl label={theme.name + ' preview appearance'} appearance={appearance} onChange={onAppearanceChange} disabled={!ready} compact={!studio} />
        {immersive && <button type="button" onClick={onExitImmersive} data-sound="close" title="Exit full preview (Esc)"
          className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink transition-[border-color,transform] duration-150 hover:border-line-strong active:scale-[.97]">
          <Minimize2 size={13} aria-hidden="true" /> Exit
        </button>}
        </div>
      </div>
      <div className={studio ? 'preview-viewport studio-viewport relative h-[var(--preview-height)] w-full flex-none overflow-hidden bg-[#101010] min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:flex-1' : 'preview-viewport relative aspect-[1.6] min-h-44 w-full flex-none overflow-hidden bg-[#101010]'}
        ref={viewport}>
        <iframe
          title={`Live ${theme.name} preview`}
          sandbox="allow-same-origin"
          tabIndex={studio ? 0 : -1}
          srcDoc={frameSource}
          ref={iframe}
          onLoad={attachLoadedFrame}
          className="block size-full origin-top-left border-0"
          style={studio ? undefined : { width: 100 / scale + '%', height: 100 / scale + '%', transform: `scale(${scale})` }}
        />
        {!ready && (
          <p className="preview-status absolute inset-0 grid place-items-center bg-surface-2 p-6 text-center text-sm text-muted" role="status">
            {error ? 'Preview unavailable. You can still download the original theme.' : <span className="inline-flex items-center gap-2 font-mono text-xs"><span className="size-1.5 animate-pulse rounded-full bg-faint" />Loading preview…</span>}
          </p>
        )}
        <noscript><p className="preview-status absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">Enable JavaScript to use the live preview.</p></noscript>
      </div>
      {ready && createPortal(
        <>
          <style>{previewCss}</style>
          <style>{`
            :root:not(.dark) { ${themeCssVariables(previewColors(config, 'light'))} }
            :root.dark { ${themeCssVariables(previewColors(config, 'dark'))} }
            ${config.css}
          `}</style>
        </>,
        frame.head,
      )}
      {ready && createPortal(<PreviewConversation slug={slug} parent={parent} onParentChange={onParentChange} modelChoices={modelChoices} agents={agents}
        thread={thread} onThread={setThread} sidebarOpen={sidebarOpen} onSidebar={setSidebarOpen}
        activity={activity} reasoning={reasoning} mob={mob} onMobChange={onMobChange} studio={studio} />, frame.body)}
    </div>
  );
}

export function GalleryPreview({ slug, theme }) {
  const { config, error } = useTheme(theme.download);
  const [appearance, setAppearance] = useState(theme.galleryAppearance || theme.appearance || 'dark');
  return <ThemePreview slug={slug} theme={theme} config={config} error={error} appearance={appearance} onAppearanceChange={setAppearance} parent={theme.previewProvider} />;
}
