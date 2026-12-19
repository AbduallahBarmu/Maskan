'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Icon } from '@/components/Icon';

const key = (threadId: string) => `maskan:pay-note-dismissed:${threadId}`;
const listeners = new Set<() => void>();
/** Closed in this page visit, for browsers that cannot store it. */
const closed = new Set<string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function isDismissed(threadId: string): boolean {
  if (closed.has(threadId)) return true;
  try {
    return window.localStorage.getItem(key(threadId)) === '1';
  } catch {
    // Storage can be switched off (private windows): the note just stays.
    return false;
  }
}

/**
 * The slim payment note under the chat header. She can close it; this browser remembers
 * that for this chat only.
 */
export function PayBanner({ threadId, paid }: { threadId: string; paid: boolean }) {
  const t = useTranslations('messages');
  const dismissed = useSyncExternalStore(
    subscribe,
    () => isDismissed(threadId),
    () => false,
  );
  if (dismissed) return null;

  function dismiss() {
    closed.add(threadId);
    try {
      window.localStorage.setItem(key(threadId), '1');
    } catch {
      // Nothing to remember it in: it stays closed until the page reloads.
    }
    listeners.forEach((listener) => listener());
  }

  return (
    <div className="mx-banner" role="note">
      <Icon name={paid ? 'coin' : 'shield'} />
      <span>{paid ? t('payNote') : t('keepOnMaskan')}</span>
      <button type="button" className="icobtn" aria-label={t('dismiss')} onClick={dismiss}>
        <Icon name="close" />
      </button>
    </div>
  );
}
