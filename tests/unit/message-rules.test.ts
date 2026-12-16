import { describe, expect, it } from 'vitest';
import {
  isRead,
  isUrgent,
  reportReference,
  scanMessage,
  sortThreads,
  unreadCount,
  validateMessage,
} from '@/lib/message-rules';
import type { Thread } from '@/types/message';

describe('validateMessage', () => {
  it('needs some words and keeps them under 2,000 characters', () => {
    expect(validateMessage('   ')).toBe('empty');
    expect(validateMessage('x'.repeat(2001))).toBe('tooLong');
    expect(validateMessage(' Salam ')).toBeNull();
  });
});

describe('scanMessage', () => {
  it('flags asking for money before acceptance', () => {
    expect(scanMessage('Please send the deposit by Western Union')).toEqual(['payment']);
    expect(scanMessage('Pay first and I will hold the room')).toEqual(['payment']);
    expect(scanMessage('Kapora lazım')).toEqual(['payment']);
  });

  it('flags moving the chat off Maskan', () => {
    expect(scanMessage('Add me on WhatsApp')).toEqual(['offPlatform']);
    expect(scanMessage('My number is +90 532 123 45 67')).toEqual(['offPlatform']);
    expect(scanMessage('write to maryam@example.com')).toEqual(['offPlatform']);
  });

  it('flags threats', () => {
    expect(scanMessage('I know where you live')).toEqual(['threat']);
  });

  it('leaves ordinary messages alone', () => {
    expect(scanMessage('I arrive at 19:00 on the 12th, room 2 is fine.')).toEqual([]);
    expect(scanMessage('Cash on arrival, please.')).toEqual([]);
  });
});

it('treats safety and a suspected man as urgent', () => {
  expect(isUrgent('safety')).toBe(true);
  expect(isUrgent('suspectedMan')).toBe(true);
  expect(isUrgent('spam')).toBe(false);
  expect(reportReference(7)).toBe('RPT-0007');
});

describe('read state', () => {
  const thread: Thread = {
    id: 't',
    kind: 'stay',
    memberIds: ['a', 'b'],
    messages: [
      { id: '1', senderId: 'a', body: 'hi', sentAt: '2027-01-01T10:00:00Z' },
      { id: '2', senderId: 'b', body: 'hello', sentAt: '2027-01-01T11:00:00Z' },
      { id: '3', senderId: 'b', body: 'there?', sentAt: '2027-01-01T12:00:00Z' },
    ],
    readAt: { a: '2027-01-01T11:30:00Z', b: '2027-01-01T12:00:00Z' },
  };

  it('counts messages from others sent after she last read', () => {
    expect(unreadCount(thread, 'a')).toBe(1);
    expect(unreadCount(thread, 'b')).toBe(0);
  });

  it('marks a message read once the others opened the chat after it', () => {
    expect(isRead(thread, thread.messages[0])).toBe(true);
    expect(isRead(thread, thread.messages[2])).toBe(false);
  });

  it('sorts chats by the newest message', () => {
    const older: Thread = { ...thread, id: 'old', messages: [thread.messages[0]] };
    const empty: Thread = { ...thread, id: 'empty', messages: [] };
    expect(sortThreads([empty, older, thread]).map((t) => t.id)).toEqual(['t', 'old', 'empty']);
  });
});
