import 'server-only';
import { replySpeed, responseRate, type ReplySpeed } from '@/lib/member-stats';
import { stayThreadId } from '@/lib/message-rules';
import type { Listing } from '@/types/listing';
import type { Stay } from '@/types/stay';
import { listingStore } from '../store/listings';
import { messageStore } from '../store/messages';
import { stayStore } from '../store/stays';
import { getRatings } from './reviews';

/** How a host answers requests, from her real requests and chats. */
export interface HostReplies {
  /** Percent of requests she answered before they expired; null before any. */
  rate: number | null;
  /** How fast she usually first answers; null before any answer. */
  speed: ReplySpeed | null;
  /** Stays she hosted that ended. */
  hosted: number;
}

/** When she first answered: accepted, asked a question or wrote in the chat. */
function firstAnswer(stay: Stay, hostId: string, chat: { senderId: string; sentAt: string }[]) {
  const times = [
    stay.instant ? undefined : stay.confirmedAt,
    stay.question?.askedAt,
    chat.find((m) => m.senderId === hostId && m.sentAt >= stay.sentAt)?.sentAt,
  ].flatMap((at) => (at ? [Date.parse(at)] : []));
  return times.length > 0 ? Math.min(...times) : null;
}

/** Every host's replies, read once: look one up by her member id. */
export async function getHostReplies(): Promise<(hostId: string) => HostReplies> {
  const [records, stays, threads] = await Promise.all([
    listingStore().all(),
    stayStore().all(),
    messageStore().all(),
  ]);
  const hostOf = new Map(records.map((r) => [r.host.id, r.host.hostId]));
  const chatOf = new Map(threads.map((t) => [t.id, t.messages]));
  const byHost = new Map<string, Stay[]>();
  for (const stay of stays) {
    const hostId = hostOf.get(stay.listingId);
    if (hostId) byHost.set(hostId, [...(byHost.get(hostId) ?? []), stay]);
  }
  const found = new Map<string, HostReplies>();
  for (const [hostId, list] of byHost) {
    const minutes = list.flatMap((stay) => {
      if (stay.instant) return [];
      const at = firstAnswer(stay, hostId, chatOf.get(stayThreadId(stay.id)) ?? []);
      return at === null ? [] : [Math.max(0, (at - Date.parse(stay.sentAt)) / 60_000)];
    });
    found.set(hostId, {
      rate: responseRate(list),
      speed: replySpeed(minutes),
      hosted: list.filter((s) => s.status === 'completed').length,
    });
  }
  return (hostId) => found.get(hostId) ?? { rate: null, speed: null, hosted: 0 };
}

/** Listings with their real numbers, for cards and the listing page. */
export async function withStats(listings: Listing[], now: Date): Promise<Listing[]> {
  if (listings.length === 0) return listings;
  const [ratings, replies] = await Promise.all([getRatings(now), getHostReplies()]);
  return listings.map((listing) => {
    const { rate, speed } = replies(listing.host.memberId);
    return { ...listing, stats: { rating: ratings.listing(listing.id), rate, speed } };
  });
}
