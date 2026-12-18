import { MASKAN_SENDER } from '@/lib/message-rules';
import type { Message, ScanFlag, Thread } from '@/types/message';
import { getDb } from '../db/client';
import { databaseMessageStore } from './messages-db';

/** What a moderator changes on a message. `null` clears the flags. */
export interface MessagePatch {
  flags?: ScanFlag[] | null;
  removedAt?: string;
}

/** Chats, their messages and who is in them, and who blocked whom. */
export interface MessageStore {
  /** Every chat, for the moderators' queues. */
  all(): Promise<Thread[]>;
  get(threadId: string): Promise<Thread | undefined>;
  /** Chats she is in now. */
  forMember(memberId: string): Promise<Thread[]>;
  /** Opens a chat with its first messages; does nothing if it is already open. */
  create(thread: Thread): Promise<void>;
  /** Adds women to a chat, or brings back one who left. */
  addMembers(threadId: string, memberIds: string[]): Promise<void>;
  removeMember(threadId: string, memberId: string): Promise<void>;
  /** Adds a message; the sender has read the chat up to it. */
  addMessage(threadId: string, message: Message): Promise<void>;
  markRead(threadId: string, memberId: string, at: string): Promise<void>;
  updateMessage(threadId: string, messageId: string, patch: MessagePatch): Promise<void>;
  isBlocked(blockerId: string, blockedId: string): Promise<boolean>;
  /** The women she blocked. */
  blockedBy(blockerId: string): Promise<string[]>;
  block(blockerId: string, blockedId: string): Promise<void>;
  unblock(blockerId: string, blockedId: string): Promise<void>;
}

let current: MessageStore | undefined;

export function messageStore(): MessageStore {
  current ??= databaseMessageStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setMessageStore(store: MessageStore): void {
  current = store;
}

/** Chats in memory: the unit tests' store, and the shape both agree on. */
export function memoryMessageStore(
  list: Thread[],
  blocks: Array<{ blockerId: string; blockedId: string }> = [],
): MessageStore {
  const find = (id: string) => list.find((t) => t.id === id);
  return {
    async all() {
      return list;
    },
    async get(id) {
      return find(id);
    },
    async forMember(memberId) {
      return list.filter((t) => t.memberIds.includes(memberId));
    },
    async create(thread) {
      if (!find(thread.id)) list.push(thread);
    },
    async addMembers(threadId, memberIds) {
      const thread = find(threadId);
      if (!thread) return;
      for (const id of memberIds) if (!thread.memberIds.includes(id)) thread.memberIds.push(id);
    },
    async removeMember(threadId, memberId) {
      const thread = find(threadId);
      if (thread) thread.memberIds = thread.memberIds.filter((m) => m !== memberId);
    },
    async addMessage(threadId, message) {
      const thread = find(threadId);
      // Same id twice (a job retried) adds nothing, as in the database.
      if (!thread || thread.messages.some((m) => m.id === message.id)) return;
      thread.messages.push(message);
      if (message.senderId !== MASKAN_SENDER) thread.readAt[message.senderId] = message.sentAt;
    },
    async markRead(threadId, memberId, at) {
      const thread = find(threadId);
      if (thread) thread.readAt[memberId] = at;
    },
    async updateMessage(threadId, messageId, patch) {
      const message = find(threadId)?.messages.find((m) => m.id === messageId);
      if (!message) return;
      if (patch.flags === null) delete message.flags;
      else if (patch.flags) message.flags = patch.flags;
      if (patch.removedAt) message.removedAt = patch.removedAt;
    },
    async isBlocked(blockerId, blockedId) {
      return blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId);
    },
    async blockedBy(blockerId) {
      return blocks.filter((b) => b.blockerId === blockerId).map((b) => b.blockedId);
    },
    async block(blockerId, blockedId) {
      if (!blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId)) {
        blocks.push({ blockerId, blockedId });
      }
    },
    async unblock(blockerId, blockedId) {
      const i = blocks.findIndex((b) => b.blockerId === blockerId && b.blockedId === blockedId);
      if (i >= 0) blocks.splice(i, 1);
    },
  };
}
