'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => {};

/**
 * The white sheet of a two-column form (globals.css, .fm). Its fields unlock once the page
 * is ready: anything typed before that would be cleared when React takes the form over.
 */
export function FormSheet({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <fieldset className="fm-sheet" disabled={!ready}>
      {children}
    </fieldset>
  );
}
