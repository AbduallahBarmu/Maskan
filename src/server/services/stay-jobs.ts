import 'server-only';
import { createHash } from 'node:crypto';
import { createTranslator } from 'next-intl';
import { stayThreadId } from '@/lib/message-rules';
import { formatDayMonth } from '@/lib/listings';
import { isStayCity, timeZoneOf } from '@/lib/places';
import { addDays, missedArrival, shouldExpire, shouldRemind } from '@/lib/stay-rules';
import { timeZone as defaultTimeZone } from '@/i18n/locales';
import type { Stay } from '@/types/stay';
import en from '../../../messages/en.json';
import { adminStore } from '../store/admin';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { messageStore } from '../store/messages';
import { stayStore } from '../store/stays';
import { postNotice } from './chats';

/**
 * What the timed jobs do (src/server/jobs runs them): a request nobody answered in 24 hours
 * expires, and the day before arrival both women get a reminder in their chat. Each one
 * reads the stay again and acts only if it still applies, and writes with fixed ids, so a
 * job that is retried, runs late or runs twice changes nothing the second time.
 */

/** Who the audit log names for a timed job: shown as "Maskan". */
export const SYSTEM_ACTOR = 'system';

export type JobOutcome = 'done' | 'skipped';

const t = createTranslator({ locale: 'en', messages: en, namespace: 'notices' });

/** A fixed UUID for one fact about one stay, so writing it again writes nothing new. */
export function stableId(...parts: string[]): string {
  const hex = createHash('sha256').update(parts.join(':')).digest('hex');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The home's time zone, by its city; Maskan's own when the city is not known. */
export async function stayTimeZone(listingId: string): Promise<string> {
  const city = (await listingStore().get(listingId))?.listing?.city;
  return isStayCity(city) ? timeZoneOf(city) : defaultTimeZone;
}

async function listingTitle(stay: Stay): Promise<string> {
  const record = await listingStore().get(stay.listingId);
  return record?.listing?.title || record?.host.draft.title || stay.listingId;
}

async function audit(
  stay: Stay,
  action: 'expiredRequest' | 'remindedArrival' | 'missedArrival',
  at: Date,
) {
  await adminStore().appendAudit({
    id: `aud-${stableId(stay.id, action)}`,
    at: at.toISOString(),
    staffId: SYSTEM_ACTOR,
    action,
    about: stay.reference,
    link: { kind: 'stay', id: stay.id },
  });
}

/** The 24-hour clock ran out: the request expires, both women are told, and it is logged. */
export async function expireRequest(stayId: string, now: Date = new Date()): Promise<JobOutcome> {
  const stay = await stayStore().get(stayId);
  if (!stay) return 'skipped';
  if (shouldExpire(stay, now)) {
    await stayStore().update(stayId, { status: 'expired' });
  } else if (stay.status !== 'expired') {
    // Answered, withdrawn, held for a report, or not due yet.
    return 'skipped';
  }
  // Also when an earlier try saved the status and then failed: finish what it started.
  const at = stay.expiresAt ? new Date(stay.expiresAt) : now;
  const dates = t('dates', {
    from: formatDayMonth(stay.checkIn),
    to: formatDayMonth(stay.checkOut),
  });
  await postNotice(
    stay,
    stableId(stay.id, 'expired'),
    t('expired', { dates, listing: await listingTitle(stay) }),
    at,
  );
  await audit(stay, 'expiredRequest', now);
  return 'done';
}

/** 10:00 the day before arrival by the home's clock: one reminder in their chat, logged. */
export async function remindArrival(stayId: string, now: Date = new Date()): Promise<JobOutcome> {
  const stay = await stayStore().get(stayId);
  if (!stay) return 'skipped';
  const timeZone = await stayTimeZone(stay.listingId);
  const finishing = !!stay.remindedAt && stay.status === 'confirmed';
  if (!finishing && !shouldRemind(stay, now, timeZone)) return 'skipped';
  const guest = await memberStore().get(stay.guestId);
  const at = stay.remindedAt ? new Date(stay.remindedAt) : now;
  await postNotice(
    stay,
    stableId(stay.id, 'reminder'),
    t('reminder', {
      guest: guest?.firstName ?? '',
      listing: await listingTitle(stay),
      date: formatDayMonth(stay.checkIn),
    }),
    at,
  );
  if (!stay.remindedAt) await stayStore().update(stayId, { remindedAt: at.toISOString() });
  await audit(stay, 'remindedArrival', now);
  return 'done';
}

/**
 * The morning after her check-in day, if she has not tapped "I have arrived", Maskan asks
 * her in the stay chat (her host sees it too). Telling her trusted contacts waits for text
 * and email (D-5). Run by the upkeep job; posts once per stay.
 */
export async function checkMissedArrivals(now: Date = new Date()): Promise<number> {
  let asked = 0;
  // Only stays whose check-in day has passed lately can be missing an arrival.
  const since = addDays(now.toISOString().slice(0, 10), -60);
  for (const stay of await stayStore().all()) {
    if (stay.status !== 'confirmed' || stay.arrivedAt || stay.checkIn < since) continue;
    const timeZone = await stayTimeZone(stay.listingId);
    if (!missedArrival(stay, now, timeZone)) continue;
    const id = stableId(stay.id, 'missed-arrival');
    const thread = await messageStore().get(stayThreadId(stay.id));
    if (thread?.messages.some((m) => m.id === id)) continue;
    const guest = await memberStore().get(stay.guestId);
    await postNotice(
      stay,
      id,
      t('missedArrival', { guest: guest?.firstName ?? '', listing: await listingTitle(stay) }),
      now,
    );
    await audit(stay, 'missedArrival', now);
    asked++;
  }
  return asked;
}

/**
 * The safety net, every few minutes: whatever a scheduled job missed (the worker was
 * down, a stay changed outside the app) is caught up here.
 */
export async function sweepStays(
  now: Date = new Date(),
): Promise<{ expired: number; reminded: number }> {
  let expired = 0;
  let reminded = 0;
  for (const stay of await stayStore().dueForJobs(now)) {
    if (stay.status === 'confirmed') {
      if ((await remindArrival(stay.id, now)) === 'done') reminded++;
    } else if ((await expireRequest(stay.id, now)) === 'done') expired++;
  }
  return { expired, reminded };
}
