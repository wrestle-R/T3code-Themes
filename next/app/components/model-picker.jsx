'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, LayoutGrid, Search } from 'lucide-react';
import { modelOptions, previewModels } from '../themes';
import { ProviderMark } from './provider-mark';

export function ModelPicker({ value, onChange, reasoning, onReasoningChange, composer = false }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const id = useId();
  const selected = modelOptions.find(model => model.value === value) || modelOptions[0];
  const name = selected.label + (reasoning ? ', ' + reasoning : '');
  const label = composer ? (name.startsWith(selected.provider) ? name : selected.provider + " " + name) : 'Main thread model';

  function close() {
    setOpen(false);
    trigger.current.focus({ preventScroll: true });
  }

  return <>
    <button ref={trigger} type="button" className={composer ? 'composer-picker' : 'studio-model-trigger'}
      data-chat-provider-model-picker={composer || undefined} data-value={value} aria-haspopup="dialog"
      aria-label={label} aria-controls={open ? id : undefined} aria-expanded={open} disabled={!onChange}
      onClick={() => setOpen(!open)} onKeyDown={event => {
        if (['ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); setOpen(true); }
      }}>
      <span data-chat-provider-model-picker-icon="" aria-hidden="true"><ProviderMark provider={selected.provider} /></span>
      <span data-chat-provider-model-picker-label="">{name}</span>
      {onChange && <ChevronDown size={13} aria-hidden="true" className="preview-model-chevron" />}
    </button>
    {open && createPortal(
      <PickerPanel id={id} label={label} trigger={trigger.current} selected={selected} close={close}
        onChange={onChange} reasoning={reasoning} onReasoningChange={onReasoningChange} />,
      trigger.current.ownerDocument.body
    )}
  </>;
}

function PickerPanel({ id, label, trigger, selected, close, onChange, reasoning, onReasoningChange }) {
  const panel = useRef(null);
  const input = useRef(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(selected.value);
  const matches = modelOptions.filter(model => (!filter || filter === model.provider) &&
    (model.provider + ' ' + model.label).toLowerCase().includes(query.trim().toLowerCase()));
  const index = Math.max(0, matches.findIndex(model => model.value === active));

  useLayoutEffect(() => {
    const el = panel.current;
    const doc = trigger.ownerDocument;
    const view = doc.defaultView;
    function place() {
      const rect = trigger.getBoundingClientRect();
      const above = rect.top - 14;
      const below = view.innerHeight - rect.bottom - 14;
      const up = below < 342 && above > below;
      const height = Math.min(342, view.innerHeight - 16, Math.max(248, up ? above : below));
      const top = up ? rect.top - height - 6 : rect.bottom + 6;
      Object.assign(el.style, {
        height: height + 'px',
        top: Math.max(8, Math.min(top, view.innerHeight - height - 8)) + 'px',
        left: Math.max(8, Math.min(rect.right - el.offsetWidth, view.innerWidth - el.offsetWidth - 8)) + 'px',
      });
    }
    function outside(event) {
      if (!el.contains(event.target) && !trigger.contains(event.target)) close();
    }
    place();
    input.current.focus({ preventScroll: true });
    view.addEventListener('resize', place);
    doc.addEventListener('scroll', place, true);
    doc.addEventListener('pointerdown', outside);
    view.addEventListener('blur', close);
    return () => {
      view.removeEventListener('resize', place);
      doc.removeEventListener('scroll', place, true);
      doc.removeEventListener('pointerdown', outside);
      view.removeEventListener('blur', close);
    };
  }, [trigger]);

  useLayoutEffect(() => {
    panel.current.querySelector('[data-highlighted]')?.scrollIntoView({ block: 'nearest' });
  }, [index, query, filter]);

  function choose(model) {
    if (!model) return;
    onChange(model.value);
    close();
  }

  function keyDown(event) {
    const { key } = event;
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    if (key === 'Tab') {
      const items = [...panel.current.querySelectorAll('button:not([role=option]),input')];
      const next = items.indexOf(event.target) + (event.shiftKey ? -1 : 1);
      if (next < 0 || next >= items.length) close();
    }
    if ((event.ctrlKey || event.metaKey) && /^[1-9]$/.test(key)) {
      event.preventDefault();
      choose(matches[Number(key) - 1]);
    } else if (event.target === input.current && matches.length && !event.nativeEvent.isComposing) {
      if (key === 'Enter') { event.preventDefault(); choose(matches[index]); }
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        const next = (index + (key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
        setActive(matches[next].value);
      }
    }
  }

  return <div id={id} ref={panel} role="dialog" aria-label="Select model" data-slot="popover-popup"
    className="t3-model-panel" data-lenis-prevent="" onKeyDown={keyDown}>
    <div data-model-picker-sidebar="" className="model-rail">
      {['', ...Object.keys(previewModels)].map(provider => <button type="button" key={provider}
        aria-pressed={filter === provider} aria-label={provider || 'All models'} title={provider || 'All models'}
        onClick={() => { setFilter(provider); setQuery(''); setActive(provider || selected.value); input.current.focus(); }}>
        {provider ? <ProviderMark provider={provider} /> : <LayoutGrid size={16} />}
      </button>)}
    </div>
    <div data-model-picker-content="" className="model-results">
      <label className="model-search"><Search size={15} aria-hidden="true" />
        <input ref={input} role="combobox" aria-label="Search models" placeholder="Search models..." autoComplete="off"
          aria-expanded="true" aria-controls={id + '-list'} aria-activedescendant={matches.length ? id + '-' + index : undefined}
          value={query} onChange={event => { setQuery(event.target.value); setActive(''); }} />
      </label>
      <div id={id + '-list'} className="model-list" role="listbox" aria-label={label}>
        {matches.map((model, i) => <button type="button" key={model.value} id={id + '-' + i} tabIndex={-1}
          role="option" aria-selected={selected.value === model.value} data-value={model.value}
          data-highlighted={index === i || undefined} onClick={() => choose(model)}>
          <ProviderMark provider={model.provider} />
          <span>{model.label}</span>
          {selected.value === model.value && <Check size={14} aria-hidden="true" />}
          {i < 9 && <kbd aria-hidden="true">Ctrl+{i + 1}</kbd>}
        </button>)}
        {!matches.length && <p role="status">No matching models</p>}
      </div>
    </div>
    <div className="model-effort" data-model-picker-effort="">
      <span>Reasoning</span>
      {['Low', 'Medium', 'High'].map(level => <button key={level} type="button" data-effort-row=""
        aria-pressed={reasoning === level} onClick={() => { onReasoningChange(level); close(); }}>
        {level}{reasoning === level && <Check size={14} aria-hidden="true" />}
      </button>)}
    </div>
  </div>;
}
