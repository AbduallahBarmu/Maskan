/** Why the safety scan held a message for a moderator. */
/** `trigger`: a word or phrase on the moderators' list (admin > Moderation rules). */
export type ScanFlag = 'payment' | 'offPlatform' | 'threat' | 'trigger';

export interface Message {
  id: string;
  senderId: string;
  body: string;
  sentAt: string;
  /** Set by the safety scan; a moderator can read the thread. */
  flags?: ScanFlag[];
  /** A moderator removed it: the chat shows that it was removed, not what it said. */
  removedAt?: string;
}

/** A stay chat opens with the request; plan and event chats arrive in Stage 1.6. */
export type ThreadKind = 'stay' | 'plan' | 'event';

export interface Thread {
  id: string;
  kind: ThreadKind;
  memberIds: string[];
  /** Plan or event name; a stay chat is named after the other member. */
  title?: string;
  stayId?: string;
  messages: Message[];
  /** When each member last read the thread. */
  readAt: Record<string, string>;
}

export type { Report, ReportCategory } from './report';

export interface Block {
  blockerId: string;
  blockedId: string;
}
