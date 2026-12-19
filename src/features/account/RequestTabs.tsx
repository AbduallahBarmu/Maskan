'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface RequestTab {
  id: 'in' | 'out';
  label: string;
  count: number;
  panel: ReactNode;
}

/** Requests waiting for her, and the ones she sent: two tabs, one panel shown. */
export function RequestTabs({
  label,
  tabs,
  initial,
}: {
  label: string;
  tabs: [RequestTab, RequestTab];
  initial: RequestTab['id'];
}) {
  const [on, setOn] = useState(initial);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKey(event: KeyboardEvent, index: number) {
    const last = tabs.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setOn(tabs[next].id);
    refs.current[next]?.focus();
  }

  return (
    <>
      <div className="acc-tabs" role="tablist" aria-label={label}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`req-tab-${tab.id}`}
            aria-controls={`req-panel-${tab.id}`}
            aria-selected={on === tab.id}
            tabIndex={on === tab.id ? 0 : -1}
            onClick={() => setOn(tab.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {tab.label}
            <span className="acc-n">{tab.count}</span>
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`req-panel-${tab.id}`}
          aria-labelledby={`req-tab-${tab.id}`}
          hidden={on !== tab.id}
          tabIndex={0}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
