'use client';

import { useEffect, useRef } from 'react';

/** How often an open chat or the inbox checks for new messages. */
export const CHAT_REFRESH_MS = 5_000;
/** How often the Messages tab checks its unread count. */
export const UNREAD_REFRESH_MS = 15_000;

/**
 * Calls `check` every `ms` while the page is in view, and at once when she comes back to
 * it. Nothing runs while the tab is hidden or the phone is offline.
 */
export function useWhileVisible(check: () => void, ms: number) {
  const latest = useRef(check);
  useEffect(() => {
    latest.current = check;
  });
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) latest.current();
    };
    const timer = window.setInterval(run, ms);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [ms]);
}
