'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';

export interface PurposeMenuProps {
  label: string;
  options: { value: string; label: string }[];
  initial: string;
}

/**
 * The purpose field in the plan search: a white menu in place of the browser's own list.
 * It is a <details> with radio buttons, so it opens, chooses and submits without JavaScript;
 * the script only shows the choice and closes the menu.
 */
export function PurposeMenu({ label, options, initial }: PurposeMenuProps) {
  const [value, setValue] = useState(initial);
  const box = useRef<HTMLDetailsElement>(null);

  const close = (refocus: boolean) => {
    if (!box.current?.open) return;
    box.current.open = false;
    if (refocus) box.current.querySelector('summary')?.focus();
  };

  useEffect(() => {
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, []);

  return (
    <details
      ref={box}
      className="ts-menu"
      onKeyDown={(e) => {
        const onOption = e.target instanceof HTMLInputElement;
        // Enter on an option takes it; without this it would send the search.
        if (e.key === 'Escape' || (e.key === 'Enter' && onOption)) {
          e.preventDefault();
          close(true);
        }
      }}
    >
      <summary id="pf-purpose">
        <span className="ts-lbl">{label}</span>
        <span className="ts-val">{options.find((o) => o.value === value)?.label}</span>
        <Icon name="chevron" size={16} />
      </summary>
      <div className="ts-opts" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name="purpose"
              value={o.value}
              defaultChecked={o.value === initial}
              className="sr-only"
              onChange={() => setValue(o.value)}
            />
            <span onPointerUp={() => setTimeout(() => close(true))}>
              {o.label}
              <Icon name="check" size={16} />
            </span>
          </label>
        ))}
      </div>
    </details>
  );
}
