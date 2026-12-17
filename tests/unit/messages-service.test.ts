import { describe, expect, it } from 'vitest';
import { members, SIGNED_IN_MEMBER_ID } from '@/server/db/sample/members';
import {
  activeStayWith,
  blockMember,
  getThread,
  getThreads,
  markRead,
  reportMessage,
  sendMessage,
  unblockMember,
} from '@/server/services/messages';
import { askGuest } from '@/server/services/hosting';
import { book, cancel } from '@/server/services/stays';

const layla = SIGNED_IN_MEMBER_ID;
const now = new Date();

describe('inbox', () => {
  it('lists her chats, newest first, with unread counts', async () => {
    const threads = await getThreads(layla, now);
    expect(threads.map((t) => t.name)).toEqual(
      expect.arrayContaining(['Maryam', 'Zeynep', 'Sena', 'Hatice', 'Cappadocia plan']),
    );
    expect(threads.find((t) => t.name === 'Cappadocia plan')?.unread).toBe(3);
    const times = threads.map((t) => t.last?.sentAt ?? '');
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('opening a chat marks it read', async () => {
    await markRead(layla, 'thread-plan-cappadocia', now);
    expect((await getThreads(layla, now)).find((t) => t.name === 'Cappadocia plan')?.unread).toBe(
      0,
    );
  });

  it('never shows a chat she is not in', async () => {
    expect(await getThread('member-zeynep', 'thread-1042', now)).toBeNull();
    expect((await sendMessage('member-zeynep', 'thread-1042', 'hi', now)).ok).toBe(false);
  });
});

describe('sending', () => {
  it('adds the message and flags risky ones for a moderator', async () => {
    const plain = await sendMessage(layla, 'thread-1057', 'I arrive at 19:00.', now);
    expect(plain.ok && plain.message.flags).toBeUndefined();
    const risky = await sendMessage(layla, 'thread-1057', 'Can I pay first by IBAN?', now);
    // "IBAN" is also on the moderators' trigger list.
    expect(risky.ok && risky.message.flags).toEqual(['payment', 'trigger']);
    expect((await getThread(layla, 'thread-1057', now))?.flagged).toBe(true);
    expect(await sendMessage(layla, 'thread-1057', '  ', now)).toEqual({
      ok: false,
      reason: 'empty',
    });
  });

  it('a new request opens a chat with her message, and a host question lands in it', async () => {
    const result = await book(
      members.find((m) => m.id === layla)!,
      {
        listingId: 'room-near-university',
        checkIn: '2031-02-01',
        checkOut: '2031-03-01',
        guests: 1,
        message: 'Salam, a month for my course.',
        shareWithContacts: false,
        acceptRules: true,
      },
      now,
    );
    if (!result.ok) throw new Error('booking failed');
    await askGuest('member-maryam', result.stayId, 'Do you arrive before 22:00?', now);
    const view = await getThread(layla, result.threadId, now);
    expect(view?.thread.messages.map((m) => m.body)).toEqual([
      'Salam, a month for my course.',
      'Do you arrive before 22:00?',
    ]);
    expect(view?.stay?.stay.id).toBe(result.stayId);
  });
});

describe('reporting', () => {
  it('gives a reference and keeps the reporter private', async () => {
    const view = await getThread(layla, 'thread-1042', now);
    const fromMaryam = view!.thread.messages.find((m) => m.senderId === 'member-maryam')!;
    const result = await reportMessage(layla, 'thread-1042', fromMaryam.id, 'fraud', '', now);
    expect(result).toMatchObject({ ok: true, urgent: false });
    expect(result.ok && result.reference).toMatch(/^RPT-\d{4}$/);
    const urgent = await reportMessage(layla, 'thread-1042', fromMaryam.id, 'safety', '', now);
    expect(urgent.ok && urgent.urgent).toBe(true);
  });

  it('cannot report her own message', async () => {
    const view = await getThread(layla, 'thread-1042', now);
    const mine = view!.thread.messages.find((m) => m.senderId === layla)!;
    expect((await reportMessage(layla, 'thread-1042', mine.id, 'spam', '', now)).ok).toBe(false);
  });
});

describe('blocking', () => {
  it('needs a confirmed stay cancelled first', async () => {
    expect(await activeStayWith(layla, 'member-maryam', now)).toBeDefined();
    expect(await blockMember(layla, 'member-maryam', now)).toEqual({
      ok: false,
      reason: 'activeStay',
    });
  });

  it('hides the chat, stops messages both ways, and can be undone', async () => {
    expect(await blockMember(layla, 'member-zeynep', now)).toEqual({ ok: true });
    expect((await getThreads(layla, now)).map((t) => t.name)).not.toContain('Zeynep');
    expect(await sendMessage(layla, 'thread-1057', 'hi', now)).toEqual({
      ok: false,
      reason: 'blocked',
    });
    expect(await sendMessage('member-zeynep', 'thread-1057', 'hi', now)).toEqual({
      ok: false,
      reason: 'blocked',
    });
    expect((await getThread('member-zeynep', 'thread-1057', now))?.blockedBy).toBe(true);
    const asked = await book(
      members.find((m) => m.id === layla)!,
      {
        listingId: 'family-spare-room',
        checkIn: '2031-05-01',
        checkOut: '2031-05-03',
        guests: 1,
        message: 'Salam',
        shareWithContacts: false,
        acceptRules: true,
      },
      now,
    );
    expect(asked).toEqual({ ok: false, reason: 'notFound' });
    await unblockMember(layla, 'member-zeynep');
    expect((await sendMessage(layla, 'thread-1057', 'hi again', now)).ok).toBe(true);
  });

  it('a cancel note is posted to the chat', async () => {
    expect((await cancel(layla, 'stay-1071', 'Sorry, my plans changed.', now)).ok).toBe(true);
    const view = await getThread(layla, 'thread-1071', now);
    expect(view?.thread.messages.at(-1)?.body).toBe('Sorry, my plans changed.');
  });
});
