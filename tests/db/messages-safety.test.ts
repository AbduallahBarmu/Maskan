import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import { seed } from '@/server/db/seed';
import { threads as sampleThreads } from '@/server/db/sample/messages';
import { tripShares, trustedContacts } from '@/server/db/sample/safety';
import { messageStore } from '@/server/store/messages';
import { safetyStore } from '@/server/store/safety';
import { openTestDb } from './support';

const { db, pool } = openTestDb();

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

const at = (iso: string) => new Date(iso).toISOString();

describe('the database message store', () => {
  it('reads each chat as the sample data has it, messages in order', async () => {
    expect((await messageStore().all()).length).toBe(sampleThreads.length);
    for (const want of sampleThreads) {
      expect(await messageStore().get(want.id), want.id).toEqual(want);
    }
  });

  it('lists the chats she is in', async () => {
    const want = sampleThreads.filter((t) => t.memberIds.includes('member-layla')).map((t) => t.id);
    const got = (await messageStore().forMember('member-layla')).map((t) => t.id);
    expect(got.sort()).toEqual(want.sort());
  });

  it('opens a chat once, adds a message and marks it read', async () => {
    const thread = {
      id: 'thread-db-test',
      kind: 'plan' as const,
      title: 'Test plan',
      memberIds: ['member-aisha'],
      messages: [],
      readAt: {},
    };
    await messageStore().create(thread);
    await messageStore().create({ ...thread, title: 'Not this one' });
    expect((await messageStore().get(thread.id))?.title).toBe('Test plan');

    const sentAt = at('2026-12-10T10:00:00Z');
    await messageStore().addMessage(thread.id, {
      id: 'msg-db-test',
      senderId: 'member-aisha',
      body: 'Salam',
      sentAt,
    });
    await messageStore().addMembers(thread.id, ['member-noor', 'member-sara']);
    await messageStore().markRead(thread.id, 'member-noor', at('2026-12-10T11:00:00Z'));
    expect(await messageStore().get(thread.id)).toEqual({
      ...thread,
      memberIds: ['member-aisha', 'member-noor', 'member-sara'],
      messages: [{ id: 'msg-db-test', senderId: 'member-aisha', body: 'Salam', sentAt }],
      readAt: { 'member-aisha': sentAt, 'member-noor': at('2026-12-10T11:00:00Z') },
    });
  });

  it('keeps her read time when she leaves, and brings her back in place', async () => {
    await messageStore().removeMember('thread-db-test', 'member-noor');
    let thread = await messageStore().get('thread-db-test');
    expect(thread?.memberIds).toEqual(['member-aisha', 'member-sara']);
    expect(thread?.readAt['member-noor']).toBe(at('2026-12-10T11:00:00Z'));
    await messageStore().addMembers('thread-db-test', ['member-noor']);
    thread = await messageStore().get('thread-db-test');
    expect(thread?.memberIds).toEqual(['member-aisha', 'member-noor', 'member-sara']);
  });

  it('keeps messages in the order sent, even in the same millisecond', async () => {
    const sentAt = at('2026-12-10T12:00:00Z');
    for (const id of ['m-b', 'm-a', 'm-c']) {
      await messageStore().addMessage('thread-db-test', {
        id,
        senderId: 'member-aisha',
        body: id,
        sentAt,
      });
    }
    const ids = (await messageStore().get('thread-db-test'))?.messages.map((m) => m.id);
    expect(ids?.slice(-3)).toEqual(['m-b', 'm-a', 'm-c']);
  });

  it('flags and removes a message', async () => {
    await messageStore().updateMessage('thread-db-test', 'm-a', { flags: ['payment'] });
    await messageStore().updateMessage('thread-db-test', 'm-b', {
      removedAt: at('2026-12-11T09:00:00Z'),
    });
    const sent = (await messageStore().get('thread-db-test'))!.messages;
    expect(sent.find((m) => m.id === 'm-a')?.flags).toEqual(['payment']);
    expect(sent.find((m) => m.id === 'm-b')?.removedAt).toBe(at('2026-12-11T09:00:00Z'));
    await messageStore().updateMessage('thread-db-test', 'm-a', { flags: null });
    const cleared = (await messageStore().get('thread-db-test'))!.messages;
    expect(cleared.find((m) => m.id === 'm-a')?.flags).toBeUndefined();
  });

  it('blocks one way only, and unblocks', async () => {
    await messageStore().block('member-layla', 'member-selin');
    await messageStore().block('member-layla', 'member-selin');
    expect(await messageStore().isBlocked('member-layla', 'member-selin')).toBe(true);
    expect(await messageStore().isBlocked('member-selin', 'member-layla')).toBe(false);
    expect(await messageStore().blockedBy('member-layla')).toEqual(['member-selin']);
    await messageStore().unblock('member-layla', 'member-selin');
    expect(await messageStore().blockedBy('member-layla')).toEqual([]);
  });
});

describe('the database safety store', () => {
  it('reads the sample contacts and links', async () => {
    for (const [memberId, list] of Object.entries(trustedContacts)) {
      expect(await safetyStore().contacts(memberId)).toEqual(list);
    }
    for (const share of tripShares) {
      expect(await safetyStore().share(share.token)).toEqual(share);
    }
  });

  it('adds and removes her contacts in order', async () => {
    await safetyStore().addContact('member-aisha', { id: 'c-1', name: 'Mona', contact: 'm@x.com' });
    await safetyStore().addContact('member-aisha', { id: 'c-2', name: 'Huda', contact: '+90 5' });
    expect((await safetyStore().contacts('member-aisha')).map((c) => c.id)).toEqual(['c-1', 'c-2']);
    expect(await safetyStore().removeContact('member-noor', 'c-1')).toBe(false);
    expect(await safetyStore().removeContact('member-aisha', 'c-1')).toBe(true);
    await safetyStore().deleteContactsOf('member-aisha');
    expect(await safetyStore().contacts('member-aisha')).toEqual([]);
  });

  it('starts and stops links, newest first', async () => {
    const base = { memberId: 'member-aisha', kind: 'plan' as const, subjectId: 'umrah-season' };
    await safetyStore().addShare({
      ...base,
      token: 'tsh-old',
      createdAt: at('2026-12-01T00:00:00Z'),
    });
    await safetyStore().addShare({
      ...base,
      token: 'tsh-new',
      createdAt: at('2026-12-02T00:00:00Z'),
    });
    expect((await safetyStore().shares('member-aisha')).map((s) => s.token)).toEqual([
      'tsh-new',
      'tsh-old',
    ]);
    await safetyStore().stopShare('tsh-old', at('2026-12-03T00:00:00Z'));
    await safetyStore().stopShare('tsh-old', at('2026-12-04T00:00:00Z'));
    expect((await safetyStore().share('tsh-old'))?.stoppedAt).toBe(at('2026-12-03T00:00:00Z'));
    await safetyStore().stopSharesOf('member-aisha', at('2026-12-05T00:00:00Z'));
    expect((await safetyStore().share('tsh-new'))?.stoppedAt).toBe(at('2026-12-05T00:00:00Z'));
  });
});
