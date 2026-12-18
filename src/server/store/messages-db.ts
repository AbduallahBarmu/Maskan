import { MASKAN_SENDER } from '@/lib/message-rules';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Message, Thread } from '@/types/message';
import type { Db } from '../db/connect';
import { blocks, messages, threadMembers, threads } from '../db/schema';
import type { MessageStore } from './messages';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type ThreadRow = typeof threads.$inferSelect;
type MemberRow = typeof threadMembers.$inferSelect;
type MessageRow = typeof messages.$inferSelect;

/** Chats in `threads`, who is in them in `thread_members`, messages in `messages`. */
export function databaseMessageStore(db: () => Db): MessageStore {
  async function read(where?: SQL): Promise<Thread[]> {
    const rows = await db()
      .select()
      .from(threads)
      .where(where)
      .orderBy(asc(threads.createdAt), asc(threads.id));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [members, sent] = await Promise.all([
      db()
        .select()
        .from(threadMembers)
        .where(inArray(threadMembers.threadId, ids))
        .orderBy(asc(threadMembers.position)),
      db()
        .select()
        .from(messages)
        .where(inArray(messages.threadId, ids))
        .orderBy(asc(messages.seq)),
    ]);
    return rows.map((r) =>
      toThread(
        r,
        members.filter((m) => m.threadId === r.id),
        sent.filter((m) => m.threadId === r.id),
      ),
    );
  }

  /** Adds women, or brings back women who left, after the last position. */
  async function addMembers(tx: Tx | Db, threadId: string, memberIds: string[]) {
    if (memberIds.length === 0) return;
    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${threadMembers.position}) + 1, 0)::int` })
      .from(threadMembers)
      .where(eq(threadMembers.threadId, threadId));
    await tx
      .insert(threadMembers)
      .values(memberIds.map((memberId, i) => ({ threadId, memberId, position: next + i })))
      .onConflictDoUpdate({
        target: [threadMembers.threadId, threadMembers.memberId],
        set: { active: true },
      });
  }

  return {
    all: () => read(),
    async get(id) {
      return (await read(eq(threads.id, id)))[0];
    },
    forMember(memberId) {
      const mine = db()
        .select({ id: threadMembers.threadId })
        .from(threadMembers)
        .where(and(eq(threadMembers.memberId, memberId), eq(threadMembers.active, true)));
      return read(inArray(threads.id, mine));
    },
    async create(thread) {
      await db().transaction(async (tx) => {
        const created = await tx
          .insert(threads)
          .values({
            id: thread.id,
            kind: thread.kind,
            title: thread.title ?? null,
            stayId: thread.stayId ?? null,
          })
          .onConflictDoNothing()
          .returning({ id: threads.id });
        if (created.length === 0) return;
        // Women who left keep their read time, so they are rows too, marked as gone.
        const gone = Object.keys(thread.readAt).filter((id) => !thread.memberIds.includes(id));
        const rows = [...thread.memberIds, ...gone].map((memberId, position) => ({
          threadId: thread.id,
          memberId,
          active: thread.memberIds.includes(memberId),
          readAt: thread.readAt[memberId] ? new Date(thread.readAt[memberId]) : null,
          position,
        }));
        if (rows.length > 0) await tx.insert(threadMembers).values(rows);
        if (thread.messages.length > 0) {
          await tx.insert(messages).values(thread.messages.map((m) => toMessageRow(thread.id, m)));
        }
      });
    },
    async addMembers(threadId, memberIds) {
      await addMembers(db(), threadId, memberIds);
    },
    async removeMember(threadId, memberId) {
      await db()
        .update(threadMembers)
        .set({ active: false })
        .where(and(eq(threadMembers.threadId, threadId), eq(threadMembers.memberId, memberId)));
    },
    async addMessage(threadId, message) {
      await db().transaction(async (tx) => {
        // A job that runs twice posts its notice once: same id, nothing new.
        const added = await tx
          .insert(messages)
          .values(toMessageRow(threadId, message))
          .onConflictDoNothing({ target: messages.id })
          .returning({ id: messages.id });
        if (added.length === 0) return;
        await tx
          .update(threadMembers)
          .set({ readAt: new Date(message.sentAt) })
          .where(
            and(eq(threadMembers.threadId, threadId), eq(threadMembers.memberId, message.senderId)),
          );
      });
    },
    async markRead(threadId, memberId, at) {
      await db()
        .update(threadMembers)
        .set({ readAt: new Date(at) })
        .where(and(eq(threadMembers.threadId, threadId), eq(threadMembers.memberId, memberId)));
    },
    async updateMessage(threadId, messageId, patch) {
      const set: Partial<typeof messages.$inferInsert> = {};
      if (patch.flags !== undefined) set.flags = patch.flags;
      if (patch.removedAt) set.removedAt = new Date(patch.removedAt);
      if (Object.keys(set).length === 0) return;
      await db()
        .update(messages)
        .set(set)
        .where(and(eq(messages.threadId, threadId), eq(messages.id, messageId)));
    },
    async isBlocked(blockerId, blockedId) {
      const rows = await db()
        .select({ id: blocks.blockerId })
        .from(blocks)
        .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
      return rows.length > 0;
    },
    async blockedBy(blockerId) {
      const rows = await db()
        .select({ id: blocks.blockedId })
        .from(blocks)
        .where(eq(blocks.blockerId, blockerId))
        .orderBy(asc(blocks.createdAt));
      return rows.map((r) => r.id);
    },
    async block(blockerId, blockedId) {
      await db().insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing();
    },
    async unblock(blockerId, blockedId) {
      await db()
        .delete(blocks)
        .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
    },
  };
}

function toMessageRow(threadId: string, m: Message) {
  return {
    id: m.id,
    threadId,
    // A notice from Maskan has no member behind it.
    senderId: m.senderId === MASKAN_SENDER ? null : m.senderId,
    body: m.body,
    sentAt: new Date(m.sentAt),
    flags: m.flags ?? null,
    removedAt: m.removedAt ? new Date(m.removedAt) : null,
  };
}

function toThread(row: ThreadRow, members: MemberRow[], sent: MessageRow[]): Thread {
  return {
    id: row.id,
    kind: row.kind,
    memberIds: members.filter((m) => m.active).map((m) => m.memberId),
    ...(row.title ? { title: row.title } : {}),
    ...(row.stayId ? { stayId: row.stayId } : {}),
    messages: sent.map((m) => ({
      id: m.id,
      senderId: m.senderId ?? MASKAN_SENDER,
      body: m.body,
      sentAt: m.sentAt.toISOString(),
      ...(m.flags && m.flags.length > 0 ? { flags: m.flags } : {}),
      ...(m.removedAt ? { removedAt: m.removedAt.toISOString() } : {}),
    })),
    readAt: Object.fromEntries(
      members.filter((m) => m.readAt).map((m) => [m.memberId, m.readAt!.toISOString()]),
    ),
  };
}
