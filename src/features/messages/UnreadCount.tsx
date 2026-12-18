'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { UNREAD_REFRESH_MS, useWhileVisible } from './live';

/** The unread count on the Messages tab, checked every few seconds while the page is open. */
export function UnreadCount({ initial }: { initial: number }) {
  const t = useTranslations('shell');
  const [count, setCount] = useState(initial);
  useWhileVisible(() => {
    fetch('/api/messages/unread', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ count: number }>) : null))
      .then((body) => {
        if (body) setCount(body.count);
      })
      .catch(() => {
        // Offline or the server is busy: keep the last count; the next check tries again.
      });
  }, UNREAD_REFRESH_MS);
  if (count <= 0) return null;
  return (
    <span className="unread" aria-label={t('unread', { count })}>
      {count > 9 ? '9+' : count}
    </span>
  );
}
