import 'server-only';
import { createTranslator } from 'next-intl';
import { timeZone as defaultTimeZone } from '@/i18n/locales';
import { eventReminderDue } from '@/lib/event-rules';
import { groupThreadId, MASKAN_SENDER } from '@/lib/message-rules';
import { formatDayMonth } from '@/lib/listings';
import { isStayCity, timeZoneOf } from '@/lib/places';
import en from '../../../messages/en.json';
import { eventStore } from '../store/events';
import { messageStore } from '../store/messages';
import { joinGroupThread } from './chats';
import { stableId } from './stay-jobs';

const t = createTranslator({ locale: 'en', messages: en, namespace: 'notices' });

/**
 * The day before an event, from 10:00 by the city's clock, everyone going gets a reminder
 * from Maskan in the event's chat, with the meeting point. Run by the upkeep job; the
 * reminder has a fixed id, so running again posts nothing new. Returns how many it posted.
 */
export async function remindEvents(now: Date = new Date()): Promise<number> {
  let posted = 0;
  for (const event of await eventStore().all()) {
    const timeZone = isStayCity(event.city) ? timeZoneOf(event.city) : defaultTimeZone;
    const rsvps = await eventStore().rsvps(event.id);
    if (!eventReminderDue(event, rsvps, now, timeZone)) continue;
    const going = rsvps.filter((r) => r.status === 'going').map((r) => r.memberId);
    if (going.length === 0) continue;
    const id = stableId(event.id, 'event-reminder');
    const existing = await messageStore().get(groupThreadId('event', event.id));
    if (existing?.messages.some((m) => m.id === id)) continue;
    const threadId = await joinGroupThread('event', event.id, event.title, [
      event.organizerId,
      ...going,
    ]);
    await messageStore().addMessage(threadId, {
      id,
      senderId: MASKAN_SENDER,
      body: t('eventReminder', {
        title: event.title,
        date: formatDayMonth(event.date),
        time: event.startTime,
        meetingPoint: event.meetingPoint,
      }),
      sentAt: now.toISOString(),
    });
    posted++;
  }
  return posted;
}
