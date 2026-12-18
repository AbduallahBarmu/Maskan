import 'server-only';
import { isStayCity } from '@/lib/places';
import { isoDay } from '@/lib/stay-rules';
import { alertStore, type AlertKind } from '../store/alerts';
import { eventStore } from '../store/events';
import { searchStays } from './listings';

/**
 * "Tell me when one is added", from an empty Stays or Events page. She sees what is new
 * on her account; the email goes out with the other emails once Maskan sends them (D-5).
 */

export interface AlertView {
  kind: AlertKind;
  /** The stay city; empty for events. */
  city: string;
  /** How many were added since she asked or last looked. */
  added: number;
  createdAt: string;
}

/** What is live now: stays in the city, or events still to come. */
async function liveIds(kind: AlertKind, city: string, now: Date): Promise<string[]> {
  if (kind === 'stay') {
    const stays = await searchStays({ city, quick: [], stayTypes: [], price: null }, now);
    return stays.map((s) => s.id);
  }
  const today = isoDay(now);
  return (await eventStore().all())
    .filter((e) => e.state === 'live' && e.date >= today)
    .map((e) => e.id);
}

export type AlertResult = { ok: true } | { ok: false; reason: 'unknownCity' };

export async function askToBeTold(
  memberId: string,
  kind: AlertKind,
  city: string,
  now: Date,
): Promise<AlertResult> {
  const where = kind === 'stay' ? city : '';
  if (kind === 'stay' && !isStayCity(city)) return { ok: false, reason: 'unknownCity' };
  await alertStore().add({
    memberId,
    kind,
    city: where,
    known: await liveIds(kind, where, now),
    createdAt: now.toISOString(),
  });
  return { ok: true };
}

export async function getAlerts(memberId: string, now: Date): Promise<AlertView[]> {
  const out: AlertView[] = [];
  for (const alert of await alertStore().forMember(memberId)) {
    const known = new Set(alert.known);
    const added = (await liveIds(alert.kind, alert.city, now)).filter((id) => !known.has(id));
    out.push({
      kind: alert.kind,
      city: alert.city,
      added: added.length,
      createdAt: alert.createdAt,
    });
  }
  return out;
}

/** She opened what is new: from now on only later ones count. */
export async function markAlertSeen(memberId: string, kind: AlertKind, city: string, now: Date) {
  await alertStore().setKnown(memberId, kind, city, await liveIds(kind, city, now));
}

export async function stopAlert(memberId: string, kind: AlertKind, city: string) {
  await alertStore().remove(memberId, kind, city);
}

/** Whether she already asked, so the button shows "We will tell you" on return. */
export async function hasAlert(memberId: string, kind: AlertKind, city: string) {
  const where = kind === 'stay' ? city : '';
  return (await alertStore().forMember(memberId)).some((a) => a.kind === kind && a.city === where);
}
