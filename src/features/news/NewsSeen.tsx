'use client';

import { useEffect, useRef } from 'react';
import { readNewsAction } from '@/server/actions/notices';
import { newsRead } from './Bell';

/** Opening the News tab is reading it. They stay marked new until she comes back. */
export function NewsSeen({ ids }: { ids: string[] }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || ids.length === 0) return;
    sent.current = true;
    readNewsAction(ids).then(newsRead, () => {
      // Offline: still unread the next time she opens it.
    });
  }, [ids]);
  return null;
}
