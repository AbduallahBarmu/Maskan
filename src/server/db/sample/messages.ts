import { stayThreadId } from '@/lib/message-rules';
import type { Block, Message, Thread } from '@/types/message';
import type { Stay } from '@/types/stay';
import { listings } from './listings';
import { SIGNED_IN_MEMBER_ID } from './members';
import { stays } from './stays';

/**
 * Sample chats for Layla. A stay chat opens with her request, so each starts with the
 * message she sent; times are relative to when the database is filled.
 */
const start = Date.now();
const minutes = (m: number) => new Date(start + m * 60_000).toISOString();
const layla = SIGNED_IN_MEMBER_ID;

let nextMessage = 1;
const msg = (senderId: string, body: string, sentAt: string): Message => ({
  id: `msg-${nextMessage++}`,
  senderId,
  body,
  sentAt,
});

function hostOf(stay: Stay): string {
  return listings.find((l) => l.id === stay.listingId)?.host.memberId ?? '';
}

/** A stay chat between guest and host, opened by her request. */
function stayThread(stay: Stay): Thread {
  const host = hostOf(stay);
  return {
    id: stayThreadId(stay.id),
    kind: 'stay',
    memberIds: [stay.guestId, host],
    stayId: stay.id,
    messages: stay.message ? [msg(stay.guestId, stay.message, stay.sentAt)] : [],
    readAt: { [stay.guestId]: stay.sentAt },
  };
}

const stay = (id: string) => stays.find((s) => s.id === id)!;

function withMessages(thread: Thread, extra: Message[], readAt: Record<string, string>): Thread {
  return {
    ...thread,
    messages: [...thread.messages, ...extra],
    readAt: { ...thread.readAt, ...readAt },
  };
}

/** Selin asked Layla for her hotel and room: flagged, then reported (RPT-0003). */
export const SELIN_THREAD_ID = 'thread-selin';
const selinThread: Thread = {
  id: SELIN_THREAD_ID,
  kind: 'stay',
  memberIds: [layla, 'member-selin'],
  messages: [
    msg('member-selin', 'Salam! I am also in Istanbul next week.', minutes(-60 * 26)),
    msg(layla, 'Salam, nice! Where will you be staying?', minutes(-60 * 26 + 6)),
    {
      ...msg(
        'member-selin',
        'Tell me your hotel name and room number, I will come and bring you a gift.',
        minutes(-60 * 26 + 8),
      ),
      id: 'selin-gift',
      flags: ['trigger'],
    },
    msg(layla, 'I prefer not to share that.', minutes(-60 * 26 + 17)),
  ],
  readAt: { [layla]: minutes(-60 * 26 + 17), 'member-selin': minutes(-60 * 26 + 17) },
};

const written: Thread[] = [
  withMessages(
    stayThread(stay('stay-1042')),
    [
      msg('member-maryam', 'Salam Layla. Do you arrive before 22:00 on the 12th?', minutes(-48)),
      msg(layla, 'Wa alaykum salam. Yes, about 19:00.', minutes(-40)),
    ],
    // Maryam read Layla's answer; Layla read everything.
    { [layla]: minutes(-40), 'member-maryam': minutes(-35) },
  ),
  stayThread(stay('stay-1057')),
  withMessages(
    stayThread(stay('stay-1063')),
    [
      msg(
        'member-sena',
        'Do you arrive before 22:00 on the 1st?',
        stay('stay-1063').question!.askedAt,
      ),
    ],
    {},
  ),
  withMessages(
    stayThread(stay('stay-1071')),
    [
      msg(
        'member-hatice',
        'Welcome! The key is with the neighbour on the first floor.',
        minutes(-300),
      ),
    ],
    { [layla]: minutes(-290) },
  ),
  {
    id: 'thread-plan-cappadocia',
    kind: 'plan',
    title: 'Cappadocia plan',
    memberIds: [layla, 'member-fatima', 'member-noor'],
    messages: [
      msg('member-fatima', 'Salam both! Shall we take the night bus on Friday?', minutes(-200)),
      msg('member-noor', 'Yes, the 21:30 one. I can book three seats.', minutes(-150)),
      msg('member-fatima', 'Perfect, I found a cave hotel for women only.', minutes(-90)),
    ],
    readAt: { [layla]: minutes(-500), 'member-fatima': minutes(-90), 'member-noor': minutes(-150) },
  },
  {
    id: 'thread-event-food-walk',
    kind: 'event',
    title: 'Halal food walk',
    memberIds: [layla, 'member-hatice', 'member-aisha'],
    messages: [msg('member-hatice', 'Organizer: meet at the fountain at 11:00.', minutes(-1440))],
    readAt: { [layla]: minutes(-1400) },
  },
  selinThread,
];

export const blocks: Block[] = [];

/** Every sample chat: the ones above, and a chat for each other sample stay. */
export const threads: Thread[] = [
  ...written,
  ...stays.filter((s) => !written.some((t) => t.stayId === s.id)).map(stayThread),
];
