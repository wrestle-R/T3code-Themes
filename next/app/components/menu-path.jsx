import { Fragment } from 'react';

/** A menu path like Settings › Appearance, set as small keycaps with a chevron between them. */
export function MenuPath({ items }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap align-[-1px]">
      {items.map((item, index) => (
        <Fragment key={item}>
          {index > 0 && (
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" className="text-faint">
              <path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span className="rounded-md border border-line bg-surface-2 px-1.5 py-px text-[0.92em] font-medium text-ink">{item}</span>
        </Fragment>
      ))}
    </span>
  );
}
