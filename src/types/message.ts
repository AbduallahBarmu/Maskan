/** Why the safety scan held a message for a moderator. */
export type ScanFlag = 'payment' | 'offPlatform' | 'threat';

export interface Message {
  id: string;
  senderId: string;
  body: string;
  sentAt: string;
  /** Set by the safety scan; a moderator can read the thread. */
  flags?: ScanFlag[];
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

export type ReportCategory = 'safety' | 'suspectedMan' | 'harassment' | 'fraud' | 'spam' | 'other';

export interface Report {
  id: string;
  /** RPT-####, shown to the reporter. */
  reference: string;
  reporterId: string;
  target:
    { kind: 'message'; threadId: string; messageId: string } | { kind: 'member'; memberId: string };
  category: ReportCategory;
  details: string;
  urgent: boolean;
  createdAt: string;
}

export interface Block {
  blockerId: string;
  blockedId: string;
}
