'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';

/**
 * The actions for one woman in the group, behind a "more" button. It is a <details>, so it
 * opens without JavaScript; the script closes it on Escape or a press elsewhere.
 */
export function MemberMenu({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const outside = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) box.current.open = false;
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
      className="tp-menu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !box.current?.open) return;
        box.current.open = false;
        box.current.querySelector('summary')?.focus();
      }}
    >
      <summary aria-label={label}>
        <Icon name="more" size={20} />
      </summary>
      <div className="tp-acts">{children}</div>
    </details>
  );
}
