'use client';

import { useMemo, useRef } from 'react';
import { lintThemeJson } from '../lib/theme-lint.mjs';
import { button, cn } from '../lib/cn';

const LINE = 21; // px, shared by the gutter, the highlight and the textarea

const TOKEN = /("(?:\\.|[^"\\\n])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])/g;
const HEX = /^"#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})"$/i;

/**
 * Colors JSON text: keys, strings, numbers, literals and punctuation. Hex
 * colors get an underline in their own color. Works on invalid JSON too,
 * since it only tokenizes. Returns React nodes with the text unchanged.
 */
export function highlightJson(text) {
  const out = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [whole, string, colon, number, literal, punct] = match;
    if (match.index > last) out.push(text.slice(last, match.index));
    const key = out.length;
    if (string && colon) out.push(<span key={key} style={{ color: 'var(--json-key)' }}>{string}</span>, <span key={key + 'c'} style={{ color: 'var(--json-punct)' }}>{colon}</span>);
    else if (string) out.push(<span key={key} style={{ color: 'var(--json-string)', ...(HEX.test(string) && { textDecoration: 'underline 2px', textDecorationColor: string.slice(1, -1), textUnderlineOffset: 3 }) }}>{string}</span>);
    else if (number) out.push(<span key={key} style={{ color: 'var(--json-number)' }}>{number}</span>);
    else if (literal) out.push(<span key={key} style={{ color: 'var(--json-literal)' }}>{literal}</span>);
    else out.push(<span key={key} style={{ color: 'var(--json-punct)' }}>{punct}</span>);
    last = match.index + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * A JSON textarea with line numbers that lints as you type: syntax errors
 * point at their line, and theme problems (bad colors, unknown roles, size,
 * no animation) are listed underneath.
 */
export function JsonEditor({ value, onChange, label = 'Theme JSON', name, required, rows = 14, placeholder, fill = false, className }) {
  const area = useRef(null);
  const gutter = useRef(null);
  const highlight = useRef(null);
  const code = useRef(null);
  const colored = useMemo(() => highlightJson(value), [value]);
  const { problems, kind } = useMemo(() => lintThemeJson(value), [value]);
  const lines = Math.max(rows, value.split('\n').length);
  const errorLines = new Set(problems.filter(problem => problem.severity === 'error' && problem.line).map(problem => problem.line));
  const errors = problems.filter(problem => problem.severity === 'error').length;
  const warnings = problems.length - errors;

  function sync() {
    const top = area.current.scrollTop;
    gutter.current.style.transform = `translateY(${-top}px)`;
    highlight.current.style.transform = `translateY(${-top}px)`;
    code.current.style.transform = `translate(${-area.current.scrollLeft}px, ${-top}px)`;
  }

  function format() {
    try {
      onChange(JSON.stringify(JSON.parse(value), null, 2) + '\n');
    } catch {
      // Formatting needs valid JSON; the lint list already says why.
    }
  }

  function jump(line) {
    const el = area.current;
    const start = value.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    el.focus();
    el.setSelectionRange(start, start + (value.split('\n')[line - 1] || '').length);
    el.scrollTop = Math.max(0, (line - 4) * LINE);
    sync();
  }

  return (
    <div className={cn('overflow-hidden rounded-[12px] border border-line bg-surface-2 focus-within:border-accent', fill && 'flex min-h-0 flex-col', className)}>
      {/* With `fill`, the code area takes whatever height the parent gives it; `rows` is then its minimum on small screens. */}
      <div className={cn('relative flex', fill && 'min-h-0 flex-1')} style={fill ? { minHeight: rows * LINE + 20 } : { height: rows * LINE + 20 }}>
        <div aria-hidden="true" className="relative w-11 shrink-0 overflow-hidden border-r border-line bg-surface/50 py-2.5">
          <div ref={gutter} className="font-mono text-[11px] text-faint">
            {Array.from({ length: lines }, (_, i) => (
              <div key={i} style={{ height: LINE, lineHeight: LINE + 'px' }}
                className={cn('pr-2 text-right tabular-nums', errorLines.has(i + 1) && 'text-red-400')}>{i + 1}</div>
            ))}
          </div>
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden py-2.5">
            <div ref={highlight}>
              {Array.from({ length: lines }, (_, i) => (
                <div key={i} style={{ height: LINE }} className={errorLines.has(i + 1) ? 'bg-red-500/12' : undefined} />
              ))}
            </div>
          </div>
          {/* The colored copy of the text sits under a transparent textarea; both share font, padding and line height. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* A div, not a pre: HTML drops a pre's leading newline, which would break hydration. */}
            <div ref={code} style={{ lineHeight: LINE + 'px' }}
              className="whitespace-pre px-3 py-2.5 font-mono text-[12.5px] text-ink">{colored}{'\n'}</div>
          </div>
          <textarea ref={area} aria-label={label} name={name} required={required} spellCheck={false} autoCapitalize="off" autoComplete="off"
            placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} onScroll={sync}
            style={{ lineHeight: LINE + 'px' }}
            className="relative block size-full resize-none whitespace-pre bg-transparent px-3 py-2.5 font-mono text-[12.5px] text-transparent caret-ink outline-none selection:bg-accent/25 selection:text-transparent placeholder:text-faint [scrollbar-width:thin]" />
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface/60 px-3 py-2">
        <p className="flex items-center gap-2 font-mono text-[11px] text-muted" aria-live="polite">
          {!value.trim() ? 'Paste a theme or a package'
            : problems.length === 0 ? <><span className="size-1.5 rounded-full bg-emerald-500" /> Looks good{kind === 'package' ? ' · package' : ' · theme'}</>
              : <>
                {errors > 0 && <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-red-500" />{errors} {errors === 1 ? 'error' : 'errors'}</span>}
                {warnings > 0 && <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-amber-400" />{warnings} {warnings === 1 ? 'warning' : 'warnings'}</span>}
              </>}
        </p>
        <button type="button" onClick={format} disabled={!value.trim()} className={button({ variant: 'ghost', size: 'sm', className: 'h-7 rounded-md px-2 font-mono text-[11px]' })}>Format</button>
      </div>
      {problems.length > 0 && (
        <ul className="max-h-32 shrink-0 overflow-auto border-t border-line px-1.5 py-1.5 [scrollbar-width:thin]">
          {problems.map((problem, index) => (
            <li key={index}>
              <button type="button" disabled={!problem.line} onClick={() => jump(problem.line)}
                className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] leading-snug text-ink-2 transition-colors hover:bg-surface disabled:cursor-default disabled:hover:bg-transparent">
                <span className={cn('mt-[5px] size-1.5 shrink-0 rounded-full', problem.severity === 'error' ? 'bg-red-500' : 'bg-amber-400')} />
                <span className="flex-1">{problem.message}</span>
                {problem.line && <span className="shrink-0 font-mono text-[11px] text-faint">L{problem.line}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
