import 'server-only';
import { cacheLife } from 'next/cache';

/**
 * Today's date for pages, cached for a day. Ages and "member since" only need the
 * day, and reading the clock directly would stop pages from being prerendered.
 * Server Actions run per request and can use `new Date()` directly.
 */
export async function today(): Promise<Date> {
  return new Date(await todayIso());
}

async function todayIso(): Promise<string> {
  'use cache';
  cacheLife('days');
  return new Date().toISOString().slice(0, 10);
}
