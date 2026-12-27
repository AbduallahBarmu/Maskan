'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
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
      {/* From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/tricky-bullfrog-41
          MIT License, Copyright (c) vinodjangid07 (Vinod Jangid) */}
      <svg className="bell-icon" viewBox="0 0 448 512" aria-hidden="true">
        <path d="M224 0c-17.7 0-32 14.3-32 32V49.9C119.5 61.4 64 124.2 64 200v33.4c0 45.4-15.5 89.5-43.8 124.9L5.3 377c-5.8 7.2-6.9 17.1-2.9 25.4S14.8 416 24 416H424c9.2 0 17.6-5.3 21.6-13.6s2.9-18.2-2.9-25.4l-14.9-18.6C399.5 322.9 384 278.8 384 233.4V200c0-75.8-55.5-138.6-128-150.1V32c0-17.7-14.3-32-32-32zm0 96h8c57.4 0 104 46.6 104 104v33.4c0 47.9 13.9 94.6 39.7 134.6H72.3C98.1 328 112 281.3 112 233.4V200c0-57.4 46.6-104 104-104h8zm64 352H224 160c0 17 6.7 33.3 18.7 45.3s28.3 18.7 45.3 18.7s33.3-6.7 45.3-18.7s18.7-28.3 18.7-45.3z" />
      </svg>
      {count > 0 && (
        <span className="unread" aria-hidden="true">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
