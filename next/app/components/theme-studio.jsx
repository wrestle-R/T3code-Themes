'use client';

import { ArrowExpand01Icon, ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, RotateLeft01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import Link from 'next/link';
import { CopyJson } from './copy-json';
import { MenuPath } from './menu-path';
import { Icon } from './glyph';
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { minecraftModelOptions, minecraftMobs, modelOptions, pondProviders, themes } from '../themes';
import { GlideSelect } from './glide-select';
import { ThemePreview, useTheme } from './theme-preview';
import { DownloadAction, RangeField, SwitchField } from './ui';
import { previewColors } from '../lib/preview-colors';
import { button, cn, eyebrow } from '../lib/cn';
import { ColorPicker, ColorPickerArea, ColorPickerContent, ColorPickerEyeDropper, ColorPickerHexInput, ColorPickerHue, ColorPickerSwatch, ColorPickerTrigger } from '@/components/motion/color-picker';


const backgrounds = [['dark', 'Dark base'], ['light', 'Light base']];

function configureTheme(base, values, slug, motionLabel) {
  if (slug === 'minecraft') {
    const overrides = [];
    if (Object.hasOwn(minecraftMobs, values.mob)) {
      overrides.push(`--mc-picked-buddy: var(--mc-${values.mob});`);
      overrides.push(`--mc-picked-fast: var(--mc-${values.mob}-fast);`);
      overrides.push(`--mc-picked-heavy: var(--mc-${values.mob}-heavy);`);
    }
    if (values.still) overrides.push('--theme-motion-state: paused;');
    return overrides.length ? { ...base, css: base.css + `\n:root { ${overrides.join(' ')} }\n` } : base;
  }
  if (slug === 'nightfall-christmas') {
    const defaults = themes[slug].defaults;
    if (!values.still && Object.keys(defaults).every(key => values[key] === defaults[key])) return base;
    const duration = 40 - values['snow-speed'] * .5;
    return {
      ...base, canvas: values.dark,
      colors: { ...base.colors, canvas: values.dark },
      variants: { ...base.variants, light: { ...base.variants.light, canvas: values.light } },
      css: base.css + `\n:root {
        --nightfall-snow-intensity: ${values['snow-intensity'] / 45};
        --nightfall-snow-density: ${Math.max(.2, values['snow-intensity'] / 45)};
        --nightfall-snow-duration: ${duration}s;
        --nightfall-light-brightness: ${values['light-brightness'] / 100};
        --nightfall-snowmen: ${values.snowmen ? 1 : 0};
        --theme-motion-state: ${values.still ? 'paused' : 'running'};
      }
      ${values.santa ? '' : '[data-workspace-area="conversation"] { --nightfall-sleigh: none; }'}
      ${values.decorations ? '' : '[data-workspace-area="conversation"] { --nightfall-tree: none; --nightfall-gift-red: none; --nightfall-gift-green: none; }'}
      :root.dark, :root:not(.dark) { --nightfall-ledge: var(${values.accumulation ? '--nightfall-snowy' : '--nightfall-bare'}); }\n`,
    };
  }
  if (motionLabel && slug !== 'koi-pond' && slug !== 'dark-texture') {
    return values.still
      ? { ...base, css: base.css + '\n:root { --theme-motion-state: paused; }\n' }
      : base;
  }

  if (slug !== 'koi-pond' && slug !== 'dark-texture') return base;

  const dark = values.dark;
  const light = values.light;
  let css;

  if (slug === 'koi-pond') {
    const speeds = pondProviders.map(provider => {
      const name = provider.toLowerCase();
      return `--koi-${name}-time: ${values[name + '-time']}s;`;
    });
    css = `:root {
  --koi-water-dark: ${dark};
  --koi-water-light: ${light};
  ${speeds.join(' ')}
}`;
    if (values.still) {
      css += '\n[data-workspace-area="conversation"]::before, [data-workspace-area="conversation"]::after, [data-assistant-citation-viewport]::before, [data-assistant-citation-viewport]::after { animation: none !important; }';
    }
  } else {
    css = `:root {
  --texture-dark: ${dark};
  --texture-light: ${light};
  --texture-grain: ${values['grain-strength'] / 100};
}`;
  }

  return {
    ...base,
    canvas: dark,
    variants: { ...base.variants, light: { ...base.variants.light, canvas: light } },
    css: base.css + '\n' + css + '\n',
  };
}

const paletteFields = {
  canvas: 'Workspace background', text: 'Main text', textMuted: 'Muted text',
  sidebar: 'Sidebar background', sidebarForeground: 'Sidebar text', sidebarMutedForeground: 'Sidebar muted text',
  sidebarRowActive: 'Current thread', messageAction: 'Send button', messageActionForeground: 'Send icon', toolbar: 'Toolbar background', toolbarForeground: 'Toolbar text',
  surfaceRaised: 'Composer background', messageSurface: 'Message background', messageForeground: 'Message text',
  accent: 'Accent', accentForeground: 'Accent text', border: 'Borders',
};
const paletteGroups = {
  Workspace: ['canvas', 'text', 'textMuted', 'border'],
  Sidebar: ['sidebar', 'sidebarForeground', 'sidebarMutedForeground', 'sidebarRowActive'],
  'Chat and composer': ['surfaceRaised', 'messageSurface', 'messageForeground', 'messageAction', 'messageActionForeground'],
  Toolbar: ['toolbar', 'toolbarForeground'],
  Accent: ['accent', 'accentForeground'],
};

const surfaceRules = {
  canvas: ['[data-chat-canvas]', 'background-color'],
  sidebar: ['[data-slot="sidebar"]', 'background-color'],
  sidebarForeground: ['[data-slot="sidebar"]', 'color'],
  sidebarRowActive: ['[data-sidebar-row][aria-current="page"]', 'background-color'],
  toolbar: ['[data-chat-header]', 'background-color'],
  toolbarForeground: ['[data-chat-header]', 'color'],
  surfaceRaised: ['[data-chat-composer-main-surface]', 'background-color'],
  messageSurface: ['[data-user-message-bubble]', 'background-color'],
  messageForeground: ['[data-user-message-bubble]', 'color'],
};

function applyPalette(config, edited) {
  if (!Object.keys(edited.light).length && !Object.keys(edited.dark).length) return config;
  // A theme can paint a surface directly in CSS. Preserve the original effects
  // and apply explicit color edits to the same surfaces in the desktop app.
  const styles = Object.entries(edited).flatMap(([mode, palette]) =>
    Object.entries(palette).filter(([token]) => Object.hasOwn(surfaceRules, token)).map(([token, color]) => {
      const [selector, property] = surfaceRules[token];
      const root = mode === 'dark' ? ':root.dark' : ':root:not(.dark)';
      return `${root} ${selector} { ${property}: ${color} !important; }`;
    }));
  // T3 Code reads the theme's own appearance from `colors` and ignores that variant,
  // so edits to it go into `colors` as well.
  const own = config.appearance === 'light' ? 'light' : 'dark';
  return {
    ...config,
    colors: { ...config.colors, ...edited[own] },
    variants: {
      ...config.variants,
      light: { ...config.variants?.light, ...edited.light },
      dark: { ...config.variants?.dark, ...edited.dark },
    },
    css: config.css + (styles.length ? '\n' + styles.join('\n') + '\n' : ''),
  };
}

function swatchValue(value, fallback = '#808080') {
  if (/^#[a-f\d]{6}$/i.test(value)) return value;
  if (/^#[a-f\d]{3}$/i.test(value)) return '#' + [...value.slice(1)].map(digit => digit + digit).join('');
  return fallback;
}

const chipClass = button({ variant: 'secondary', size: 'sm', className: 'open-theme justify-start' });

/**
 * A collapsible group of color fields. The body eases its height open and
 * shut and stays mounted (inert while closed), like a details element.
 */
function PaletteGroup({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  // Clip only while the height animates, so an open color picker can spill out of the group.
  const [settled, setSettled] = useState(true);
  const id = useId();
  return (
    <div className="palette-group border-t border-line py-1">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}
        className="group/summary flex min-h-9 w-full items-center gap-1.5 rounded-md text-left text-[13px] font-medium text-ink transition-colors hover:text-ink-2">
        <Icon icon={ArrowRight01Icon} size={14} aria-hidden="true"
          className={cn('text-faint transition-transform duration-300 ease-out-strong group-hover/summary:text-muted', open && 'rotate-90')} />
        {title}
      </button>
      <motion.div id={id} role="region" aria-label={title} inert={!open || undefined} initial={false}
        animate={open ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
        transition={{ height: { duration: 0.32, ease: [0.23, 1, 0.32, 1] }, opacity: { duration: open ? 0.24 : 0.14, ease: 'easeOut' } }}
        onAnimationStart={() => setSettled(false)} onAnimationComplete={() => setSettled(true)}
        className={open && settled ? 'overflow-visible' : 'overflow-hidden'}>
        <motion.div initial={false} animate={{ y: open ? 0 : -4 }} transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }} className="pb-1">
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}

function ColorField({ name, label, value, draft, onSwatch, onHex, onCommit }) {
  const invalid = draft != null && !/^#?[\da-f]{6}$/i.test(draft);
  const hexId = name + '-hex';

  return (
    <div className="color-setting grid min-h-10 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2" data-color-appearance={name}>
      <label htmlFor={hexId} className="truncate text-[13px] text-ink-2">{label}</label>
      {/* The picker is beUI's; a hidden native input keeps the value in the form. */}
      <input name={name} type="color" value={swatchValue(value)} onChange={event => onSwatch(name, event.target.value)} tabIndex={-1} aria-hidden="true" className="sr-only" />
      <input
        id={hexId}
        type="text"
        aria-label={label + ' hex'}
        aria-describedby={name + '-error'}
        aria-invalid={invalid}
        spellCheck={false}
        autoComplete="off"
        maxLength={7}
        value={draft ?? (value || '').toUpperCase()}
        onChange={event => onHex(name, event.target.value)}
        onBlur={() => { if (!invalid) onCommit(name); }}
        className="h-8 w-[78px] rounded-lg border border-line bg-surface-2 px-2 font-mono text-xs uppercase text-ink outline-none transition-colors focus-visible:border-accent aria-invalid:border-red-500 max-[500px]:h-10"
      />
      <ColorPicker value={swatchValue(value)} alpha={false} aria-label={label} onValueChange={hex => onSwatch(name, hex.slice(0, 7).toLowerCase())}>
        {/* Just the swatch: no label, and no padding so the chip sits centered in its ring. */}
        <ColorPickerTrigger className="size-8 justify-center gap-0 p-0 max-[500px]:size-10"><></></ColorPickerTrigger>
        <ColorPickerContent aria-label={label} align="end" className="w-[256px]">
          <ColorPickerArea />
          <div className="flex items-center gap-3">
            <ColorPickerEyeDropper />
            <div className="flex flex-1 flex-col gap-3"><ColorPickerHue /></div>
          </div>
          <div className="flex items-start gap-1.5">
            <ColorPickerHexInput />
            <ColorPickerSwatch />
          </div>
        </ColorPickerContent>
      </ColorPicker>
      <p className="hex-error col-span-full text-xs text-red-500 empty:hidden" id={name + '-error'} aria-live="polite">{invalid ? 'Enter 6 hex digits, like #E8EDE9.' : ''}</p>
    </div>
  );
}

const providerColors = { Claude: 'bg-[#d97757]', Gemini: 'bg-[#4f86e8]', OpenCode: 'bg-[#c26a8f]', OpenAI: 'bg-ink' };

function ProviderDot({ provider }) {
  return <span className={'provider-dot size-2 shrink-0 rounded-full ' + (providerColors[provider] || 'bg-accent')} data-provider={provider} aria-hidden="true" />;
}

function SubagentTest({ agentLimit, parent, setParent, agents, running, spawn, finish, disabled }) {
  return (
    <section className="school-controls" aria-labelledby="school-title">
      <header className="flex items-center justify-between gap-2">
        <h2 id="school-title" className="text-sm font-semibold tracking-[-0.01em]">Test subagents</h2>
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] text-muted" role="status">{running}{Number.isFinite(agentLimit) && ` of ${agentLimit}`} running</span>
      </header>
      <fieldset className="m-0 mt-4 grid min-w-0 gap-4 border-0 p-0" disabled={disabled}>
        <div className="grid gap-1.5 text-xs font-medium text-muted"><span aria-hidden="true">Main thread model</span>
          <GlideSelect label="Main thread model" value={parent} onChange={setParent} triggerClassName="w-full" className="w-full"
            options={modelOptions.map(group => ({ ...group, options: group.options.map(option => ({ ...option, icon: <ProviderDot provider={group.group} /> })) }))} />
        </div>
        <div className="grid gap-1.5" role="group" aria-labelledby="add-agent-label">
          <span id="add-agent-label" className="text-xs font-medium text-muted">Add a subagent</span>
          <div className="grid grid-cols-2 gap-1.5">
            {pondProviders.map(provider => (
              <button className={chipClass} type="button" key={provider} onClick={() => spawn(provider)} disabled={running >= agentLimit} aria-label={'Add ' + provider + ' subagent'}>
                <ProviderDot provider={provider} /> {provider}
              </button>
            ))}
          </div>
        </div>
      </fieldset>
      {running > 0 && (
        <ul className="m-0 mt-4 flex list-none flex-wrap gap-1.5 border-t border-line p-0 pt-4" aria-label="Running subagents">
          <AnimatePresence initial={false} mode="popLayout">
            {agents.filter(agent => agent.running).map(agent => (
              <motion.li key={agent.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}>
                <button className={button({ variant: 'secondary', size: 'sm', className: 'open-theme rounded-full pr-2' })} type="button" onClick={() => finish(agent.id)} aria-label={'Finish ' + agent.provider + ' subagent'} title={'Finish ' + agent.provider + ' subagent'}>
                  <span className="relative grid size-2 place-items-center"><span className="absolute size-2 animate-ping rounded-full bg-emerald-500/60" /><ProviderDot provider={agent.provider} /></span>
                  {agent.provider}
                  <Icon icon={Cancel01Icon} size={13} aria-hidden="true" className="text-muted" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

function InstallInstructions({ name }) {
  const steps = [
    'Download your theme JSON.',
    <>In T3 Code, open <MenuPath items={['Settings', 'Appearance']} /> and choose <strong className="font-medium text-ink">Import a file</strong>.</>,
    <>Open the JSON and select <strong className="font-medium text-ink">{name}</strong> in the theme picker.</>,
  ];
  return (
    <section id="install" popover="auto" aria-labelledby="install-title"
      className="studio-note m-auto w-[min(520px,calc(100%-2rem))] rounded-2xl border border-line-strong bg-surface p-6 text-ink shadow-[0_30px_80px_-20px_#000] [&:popover-open]:animate-rise">
      <p className={eyebrow}>Install</p>
      <h2 id="install-title" className="mt-2 text-xl font-semibold tracking-[-0.03em]">Install {name}</h2>
      <ol className="mt-5 grid list-none gap-2.5 p-0">
        {steps.map((step, index) => (
          <li key={index} className="m-0 flex gap-3 rounded-xl border border-line bg-surface-2/60 p-3.5 text-sm leading-relaxed text-muted">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 font-mono text-[11px] text-ink-2">{index + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ThemeStudio({ slug, theme = themes[slug], initialConfig }) {
  const isPond = slug === 'koi-pond';
  const livePond = slug === 'new-koi-pond';
  const agentLimit = livePond ? Infinity : 3;
  const isMinecraft = slug === 'minecraft';
  const hasBackgrounds = Boolean(theme.defaults.dark);
  const defaultParent = theme.previewProvider || 'OpenAI';
  const { config, error } = useTheme(theme.download, initialConfig);
  // Any theme whose CSS reacts to subagents gets the Agents panel, and any theme
  // that honors the shared motion switch gets a way to hold it still.
  const hasAgents = isPond || slug === 'nightfall-christmas' || Boolean(config?.css?.includes('data-subagent-group'));
  const motionLabel = theme.motionLabel || (config?.css?.includes('--theme-motion-state') ? 'Keep everything still' : null);
  const [immersive, setImmersive] = useState(false);
  const stage = useRef(null);
  const [panel, setPanel] = useState('colors');
  const [colorSearch, setColorSearch] = useState('');
  const [palette, setPalette] = useState({ light: {}, dark: {} });
  const editorScroll = useRef(null);
  const [values, setValues] = useState(theme.defaults);
  const [drafts, setDrafts] = useState({});
  const [appearance, setAppearance] = useState(theme.appearance || 'dark');
  const [parent, setParent] = useState(defaultParent);
  const [agents, setAgents] = useState([]);
  const [activity, setActivity] = useState('Idle');
  const [reasoning, setReasoning] = useState('Low');
  const running = agents.filter(agent => agent.running).length;
  const motionChanged = Object.entries(values).some(([key, value]) => theme.defaults[key] !== value);
  const configured = config && applyPalette(motionChanged ? configureTheme(config, values, slug, motionLabel) : config, palette);
  const colors = previewColors(configured, appearance);
  const extraTokens = Object.keys(colors).filter(token => !Object.hasOwn(paletteFields, token)).sort();
  const search = colorSearch.toLowerCase().trim();
  const labelToken = token => paletteFields[token] || token.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
  const visibleGroups = Object.entries({ ...paletteGroups, 'Advanced colors': extraTokens })
    .map(([group, tokens]) => [group, tokens.filter(token =>
      (token !== 'canvas' || !hasBackgrounds) &&
      (!search || (group + ' ' + labelToken(token)).toLowerCase().includes(search)))])
    .filter(([, tokens]) => tokens.length > 0);
  const hasEffects = Boolean(hasBackgrounds || motionLabel);
  const panels = [['colors', 'Colors']];
  if (hasEffects) panels.push(['effects', isPond ? 'Fish' : 'Effects']);
  if (hasAgents) panels.push(['agents', 'Agents']);
  const activePanel = panels.some(([id]) => id === panel) ? panel : 'colors';
  const showBackgrounds = hasBackgrounds && (!search || ['background', 'light base', 'dark base'].some(label => label.includes(search)));
  const invalid = Object.values(drafts).some(draft => draft != null && !/^#?[\da-f]{6}$/i.test(draft));
  const canReset = Object.keys(palette.dark).length || Object.keys(palette.light).length || invalid || values.still || agents.length > 0 || parent !== defaultParent
    || activity !== 'Idle' || reasoning !== 'Low'
    || Object.entries(theme.defaults).some(([name, value]) => values[name] !== value);

  // Full preview fills the screen: the stage covers the window and, where the
  // browser allows it, goes fullscreen. Esc or the Exit button brings it back.
  function enterImmersive() {
    setImmersive(true);
    stage.current?.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  }
  function exitImmersive() {
    setImmersive(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    if (!immersive) return;
    const onKey = event => { if (event.key === 'Escape') exitImmersive(); };
    const onFullscreen = () => { if (!document.fullscreenElement) setImmersive(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.documentElement.style.overflow = '';
    };
  }, [immersive]);

  function updateValue(name, value) {
    setValues(current => ({ ...current, [name]: value }));
  }

  function clearDraft(name) {
    setDrafts(current => ({ ...current, [name]: null }));
  }

  function updateBackground(name, value) {
    updateValue(name, value);
    if (isPond) setAppearance(name);
  }

  function updateSwatch(name, value) {
    clearDraft(name);
    updateBackground(name, value);
  }

  function updateHex(name, draft) {
    setDrafts(current => ({ ...current, [name]: draft }));
    if (/^#?[\da-f]{6}$/i.test(draft)) {
      updateBackground(name, '#' + draft.replace(/^#/, '').toLowerCase());
    }
  }

  function editPalette(name, value) {
    const [mode, token] = name.split(':');
    setPalette(current => ({ ...current, [mode]: { ...current[mode], [token]: value } }));
  }

  function renderPaletteField(token, label) {
    const name = appearance + ':' + token;
    return <ColorField key={name} name={name} label={label} value={colors[token] || '#808080'} draft={drafts[name]}
      onSwatch={(id, color) => { clearDraft(id); editPalette(id, color); }}
      onHex={(id, draft) => {
        setDrafts(current => ({ ...current, [id]: draft }));
        if (/^#?[\da-f]{6}$/i.test(draft)) editPalette(id, '#' + draft.replace(/^#/, '').toLowerCase());
      }} onCommit={clearDraft} />;
  }

  function spawn(provider) {
    setAgents(current => {
      const active = current.filter(agent => agent.running).length;
      if (active >= agentLimit) return current;
      const next = { provider, running: true, id: Math.max(0, ...current.map(agent => agent.id)) + 1 };
      if (livePond) return [...current, next];
      if (!active) return [next];
      const finishedSlot = current.findIndex(agent => !agent.running);
      return finishedSlot === -1 ? [...current, next] : current.map((agent, slot) => slot === finishedSlot ? next : agent);
    });
  }

  function finish(id) {
    setAgents(current => {
      const updated = current.map(agent => agent.id === id ? { ...agent, running: false } : agent);
      if (!livePond) return updated;
      // Completion order can differ from spawn order.
      const finished = updated.find(agent => agent.id === id);
      if (!finished) return current;
      const others = updated.filter(agent => agent.id !== id);
      return [...others.filter(agent => agent.running),
        ...others.filter(agent => !agent.running).slice(-4), finished];
    });
  }

  function reset(event) {
    event.preventDefault();
    setValues(theme.defaults);
    setDrafts({});
    setParent(defaultParent);
    setAgents([]);
    setActivity('Idle');
    setReasoning('Low');
    setPalette({ light: {}, dark: {} });
    setColorSearch('');
    setAppearance(theme.appearance || 'dark');
  }

  // copy and download read the same JSON, including the edits you just made
  const exportJson = () => JSON.stringify(configured, null, 2) + '\n';

  function download(event) {
    event.preventDefault();
    if (!configured || invalid) return;
    const url = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = slug + '.json';
    fetch('/api/theme-stats', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, download: true }), keepalive: true }).catch(() => {});
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    // Show how to install it right after the download starts.
    if (immersive) exitImmersive();
    document.getElementById('install')?.showPopover?.();
  }

  const panelButton = active => cn('relative h-8 rounded-lg px-3 text-[13px] font-medium transition-[color,transform] duration-150 ease-out-strong active:scale-[.97]',
    active ? 'text-ink' : 'text-muted hover:text-ink');
  const fieldsetClass = 'm-0 min-w-0 border-0 p-0';
  const legendClass = 'mb-1 p-0 text-[13px] font-semibold text-ink';
  const effectSelect = 'parent-control mob-activity mt-4 grid gap-1.5 text-xs font-medium text-muted first:mt-0';

  return (
    <main id="main" data-studio={slug}
      className={cn('studio mx-auto w-full max-w-[1480px] px-4 pb-10 sm:px-6',
        // On desktop the whole studio fits the window: title row, then the workspace fills the rest.
        // The bottom gap makes it plain that the page ends here and doesn't scroll.
        'min-[900px]:flex min-[900px]:h-[calc(100dvh-var(--header-h))] min-[900px]:min-h-[560px] min-[900px]:flex-col min-[900px]:pb-9',
        '[--preview-height:max(310px,50svh)] max-[500px]:[--preview-height:max(302px,43svh)]')}>
      <header className="studio-intro flex shrink-0 flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-4 pt-4 min-[900px]:pb-3 min-[900px]:pt-3">
        <div className="min-w-0">
          <Link href="/" data-sound="back" className="group inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink">
            <Icon icon={ArrowLeft01Icon} size={13} className="transition-transform duration-200 ease-out-strong group-hover:-translate-x-0.5" /> Collection
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.04em] sm:text-[30px]">{theme.name}</h1>
            {theme.tags && <div className="flex flex-wrap gap-1">
              {theme.tags.map(tag => <span key={tag} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted">{tag}</span>)}
            </div>}
            {theme.author && <p className="theme-byline flex items-center gap-1.5 text-[13px] text-muted">
            {theme.github && <img src={`https://github.com/${theme.github.split('github.com/')[1]}.png?size=40`} alt="" width={18} height={18} className="size-[18px] rounded-full border border-line bg-surface-2" />}
            By {theme.github ? <a href={theme.github} className="font-medium text-ink-2 underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">{theme.author}</a> : theme.author}
            {theme.website && <> · <a href={theme.website} className="underline decoration-transparent underline-offset-4 hover:decoration-current">Website</a></>}
          </p>}
          </div>
          {livePond && <p className="mt-1 text-xs text-muted">Tap the water to feed the koi. The CSS download makes them dart instead.</p>}
        </div>
        <div className="studio-header-actions flex flex-wrap items-center gap-2 max-[500px]:w-full max-[500px]:gap-1.5">
          <button type="button" className={button({ className: 'open-theme max-[500px]:gap-1.5 max-[500px]:px-2.5 max-[500px]:text-[13px]' })} onClick={enterImmersive} data-sound="open">
            <Icon icon={ArrowExpand01Icon} size={15} /> Full preview
          </button>
          {config && (
            <div className="flex items-center gap-2 max-[500px]:gap-1.5 max-[420px]:basis-full">
              <CopyJson value={exportJson} disabled={invalid} />
              <DownloadAction form="theme-settings" disabled={invalid} />
            </div>
          )}
        </div>
      </header>

      <div className="studio-workspace grid items-start gap-4 min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:grid-cols-[minmax(0,1fr)_320px] min-[900px]:items-stretch">
        <section ref={stage} data-immersive={immersive || undefined}
          className={cn('studio-stage min-w-0 overflow-clip border bg-surface',
            immersive
              ? 'fixed inset-0 z-[80] flex flex-col rounded-none border-0 [--preview-height:calc(100dvh-46px)] animate-[immersive-in_.42s_cubic-bezier(.32,.72,0,1)]'
              : 'rounded-2xl border-line-strong shadow-[0_24px_60px_-30px_#000] min-[900px]:flex min-[900px]:min-h-0 min-[900px]:flex-col max-[899px]:sticky max-[899px]:top-[var(--header-h)] max-[899px]:z-[4]')}
          aria-label={theme.name + ' preview'}>
          <ThemePreview slug={slug} theme={theme} config={configured} error={error} appearance={appearance} onAppearanceChange={setAppearance} studio
            parent={parent} onParentChange={setParent} modelChoices={isMinecraft ? minecraftModelOptions : modelOptions}
            immersive={immersive} onExitImmersive={exitImmersive} agents={agents} activity={activity} mob={values.mob}
            reasoning={isMinecraft ? reasoning : undefined}
            onMobChange={isMinecraft ? mob => updateValue('mob', mob) : undefined} />
        </section>

        <aside className="studio-sidebar flex min-w-0 flex-col overflow-clip rounded-2xl border border-line bg-surface min-[900px]:h-full min-[900px]:min-h-0"
          id="customize" aria-label="Theme controls">
          <div className="editor-bar flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2 max-[899px]:sticky max-[899px]:top-[calc(var(--header-h)+var(--preview-height)+46px)] max-[899px]:z-[3]">
            <div className="editor-panels flex items-center gap-0.5" role="group" aria-label="Theme settings">
              {panels.map(([id, label]) => (
                <button type="button" key={id} aria-controls={`theme-${id}`} aria-pressed={id === activePanel} className={panelButton(id === activePanel)} onClick={() => {
                  setPanel(id);
                  editorScroll.current.scrollTop = 0;
                }}>
                  {id === activePanel && <motion.span layoutId={'panel-pill-' + slug} aria-hidden="true" transition={{ type: 'spring', duration: 0.3, bounce: 0.12 }}
                    className="absolute inset-0 rounded-lg border border-line bg-surface-2" />}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
            {config && <button className={button({ variant: 'ghost', size: 'icon', className: 'editor-reset size-8 rounded-lg [&:not(:disabled):active_svg]:-rotate-90 [&_svg]:transition-transform [&_svg]:duration-300' })} type="reset" form="theme-settings" disabled={!canReset} title="Reset theme" aria-label="Reset"><Icon icon={RotateLeft01Icon} size={14} aria-hidden="true" /></button>}
          </div>
          <div className="editor-scroll min-h-0 px-3.5 pb-5 pt-4 min-[900px]:flex-1 min-[900px]:overflow-auto min-[900px]:[scrollbar-gutter:stable] [scrollbar-width:thin]" ref={editorScroll}>
            {error ? (
              <p className="studio-fallback mt-2 text-sm text-muted">Customization is unavailable. <a className={button({ size: 'sm', className: 'open-theme mt-3 flex w-fit' })} href={theme.download} download>Download original theme</a></p>
            ) : (
              <form id="theme-settings" onSubmit={download} onReset={reset}>
                <fieldset className={cn('settings-controls', fieldsetClass)} disabled={!configured}>
                  <div className="palette-fields" id="theme-colors" hidden={activePanel !== 'colors'}>
                    <p className="editor-mode mb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-faint">{appearance === 'dark' ? 'Dark palette' : 'Light palette'}</p>
                    <label className="editor-search mb-3 flex h-9 items-center gap-2 rounded-[10px] border border-line bg-surface-2 px-2.5 text-faint transition-colors focus-within:border-accent">
                      <Icon icon={Search01Icon} size={14} aria-hidden="true" />
                      <input type="search" placeholder="Find a color" aria-label="Find a color" value={colorSearch} onChange={event => setColorSearch(event.target.value)}
                        className="h-full w-full min-w-0 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint focus-visible:outline-none" />
                    </label>
                    {showBackgrounds && <PaletteGroup title="Background" key={search + ':background'} defaultOpen>
                      {backgrounds.map(([name, label]) => (
                        <ColorField key={name} name={name} label={label} value={values[name]} draft={drafts[name]} onSwatch={updateSwatch} onHex={updateHex} onCommit={clearDraft} />
                      ))}
                    </PaletteGroup>}
                    {visibleGroups.map(([group, tokens]) => (
                      <PaletteGroup title={group} key={search + ':' + group} defaultOpen={Boolean(search) || group === 'Workspace'}>
                        {tokens.map(token => renderPaletteField(token, labelToken(token)))}
                      </PaletteGroup>
                    ))}
                    {!showBackgrounds && visibleGroups.length === 0 && <p className="settings-hint mt-1 text-xs text-muted">No colors match this search.</p>}
                  </div>
                  {hasEffects && <div className="motion-fields grid gap-5" id="theme-effects" hidden={activePanel !== 'effects'}>
                    {isMinecraft && <div>
                      <div className={effectSelect}><span aria-hidden="true">Main thread model</span>
                        <GlideSelect label="Main thread model" value={parent} onChange={setParent} options={minecraftModelOptions} className="w-full" triggerClassName="w-full" />
                      </div>
                      <div className={effectSelect}><span aria-hidden="true">Reasoning level</span>
                        <GlideSelect label="Reasoning level" value={reasoning} onChange={setReasoning} className="w-full" triggerClassName="w-full"
                          options={['Low', 'Medium', 'High'].map(level => ({ value: level, label: level }))} />
                      </div>
                      <div className={effectSelect}><span aria-hidden="true">Preview activity</span>
                        <GlideSelect label="Preview activity" value={activity} onChange={setActivity} className="w-full" triggerClassName="w-full"
                          options={['Idle', 'Reasoning', 'Coding', 'Approval', 'Error', 'Background'].map(state => ({ value: state, label: state }))} />
                      </div>
                    </div>}
                    {slug === 'dark-texture' && (
                      <RangeField name="grain-strength" label="Grain strength" value={values['grain-strength']} onChange={updateValue} />
                    )}
                    {slug === 'nightfall-christmas' && <>
                      <fieldset className={fieldsetClass}><legend className={legendClass}>Snowfall</legend>
                        <RangeField name="snow-intensity" label="Snowfall intensity" value={values['snow-intensity']} onChange={updateValue} />
                        <RangeField name="snow-speed" label="Snowfall speed" min={0} max={70} value={values['snow-speed']} onChange={updateValue} />
                        <SwitchField label="Snow on the chat box" checked={values.accumulation} onChange={v => updateValue('accumulation',v)} />
                      </fieldset>
                      <fieldset className={fieldsetClass}><legend className={legendClass}>Decorations</legend>
                        <RangeField name="light-brightness" label="Light glow" value={values['light-brightness']} onChange={updateValue} />
                        <SwitchField label="Show snowmen" checked={values.snowmen} onChange={v => updateValue('snowmen',v)} />
                        <SwitchField label="Trees and gifts" checked={values.decorations} onChange={v => updateValue('decorations', v)} />
                        <SwitchField label="Santa flies past" checked={values.santa} onChange={v => updateValue('santa', v)} />
                      </fieldset>
                    </>}
                    {motionLabel && (
                      <SwitchField label={motionLabel} checked={Boolean(values.still)} onChange={checked => updateValue('still', checked)} disabled={!configured} />
                    )}
                    {isPond && (
                      <fieldset className={fieldsetClass}>
                        <legend className={legendClass}>Fish movement</legend>
                        <p className="settings-hint text-xs text-muted">Longer laps slow the fish down.</p>
                        {pondProviders.map(provider => {
                          const name = provider.toLowerCase() + '-time';
                          const label = <><ProviderDot provider={provider} /> {provider} lap time</>;
                          return <RangeField key={name} name={name} label={label} min={10} max={120} unit=" s" value={values[name]} onChange={updateValue} disabled={!configured || Boolean(values.still)} />;
                        })}
                        <SwitchField label="Keep fish still" checked={Boolean(values.still)} onChange={checked => updateValue('still', checked)} disabled={!configured} />
                      </fieldset>
                    )}
                  </div>}
                </fieldset>
              </form>
            )}
            {hasAgents && <div id="theme-agents" hidden={activePanel !== 'agents'}>
              <SubagentTest agentLimit={agentLimit} parent={parent} setParent={setParent} agents={agents} running={running} spawn={spawn} finish={finish} disabled={!configured} />
            </div>}
          </div>
        </aside>
      </div>
      <InstallInstructions name={theme.name} />
    </main>
  );
}
