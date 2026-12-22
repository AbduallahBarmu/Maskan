'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { useWhileVisible } from '@/features/messages/live';
import { routes } from '@/lib/routes';

/** News comes now and then: once a minute is soon enough. */
const REFRESH_MS = 60_000;
const READ_EVENT = 'maskan:news-read';

/** She read something since the app was opened, so a count from the server may be old. */
let readHere = false;

/** Tells the bell that she read something on this page. */
export function newsRead() {
  readHere = true;
  window.dispatchEvent(new Event(READ_EVENT));
}

/** The bell in the header, with how much from Maskan she has not read. */
export function Bell({ initial }: { initial: number }) {
  const t = useTranslations('shell');
  const [count, setCount] = useState(initial);
  const check = () => {
    fetch('/api/notices/unread', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ count: number }>) : null))
      .then((body) => {
        if (body) setCount(body.count);
      })
      .catch(() => {
        // Offline or the server is busy: keep the last count; the next check tries again.
      });
  };
  useWhileVisible(check, REFRESH_MS);
  useEffect(() => {
    window.addEventListener(READ_EVENT, check);
    // The news can be marked read before this bell is on the page to hear it.
    if (readHere) check();
    return () => window.removeEventListener(READ_EVENT, check);
  }, []);
  return (
    <Link
      className="bell"
      href={routes.accountNotices}
      aria-label={count > 0 ? t('bellUnread', { count }) : t('bell')}
    >
      <Icon name="bell" size={22} />
      {count > 0 && (
        <span className="unread" aria-hidden="true">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
