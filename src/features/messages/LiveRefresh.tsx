'use client';

import { useRouter } from 'next/navigation';
import { CHAT_REFRESH_MS, useWhileVisible } from './live';

/**
 * Keeps a chat or the inbox up to date: the server part of the page is fetched again every
 * few seconds while she looks at it, so new messages and "Read" appear without a reload.
 * What she is typing stays: only the server's part changes.
 */
export function LiveRefresh() {
  const router = useRouter();
  useWhileVisible(() => router.refresh(), CHAT_REFRESH_MS);
  return null;
}
