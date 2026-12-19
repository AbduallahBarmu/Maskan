import { describe, expect, it } from 'vitest';
import { followUp } from '@/features/account/follow-up';
import type { AccountSummary } from '@/server/services/account';

const now = new Date('2027-01-05T09:00:00Z');

function summary(over: Partial<AccountSummary> = {}): AccountSummary {
  return {
    mode: 'traveler',
    host: null,
    traveler: true,
    sentStays: [],
    nextStay: null,
    upcomingStays: 0,
    plans: [],
    sentPlans: [],
    events: [],
    sentEvents: [],
    organizing: [],
    eventRequests: [],
    planRequests: [],
    reviews: [],
    savedStays: 0,
    trustedContacts: 1,
    ...over,
  };
}

const verified = { tier: 'verified', verification: 'verified', photo: '/p.jpg' } as const;

function waitingRequest(id: string, expiresAt: string) {
  return {
    stay: { id, checkIn: '2027-01-12', checkOut: '2027-03-12', guests: 1, expiresAt },
    status: 'requested',
    listing: { title: 'Room near the university' },
    guest: { firstName: 'Layla' },
  };
}

function host(over: object = {}): AccountSummary['host'] {
  return {
    waiting: [],
    arrivals: [],
    staysHosted: 0,
    liveListings: 1,
    pausedListings: 0,
    hasListings: true,
    ...over,
  } as unknown as AccountSummary['host'];
}

describe('needs you now', () => {
  it('is empty when nothing waits on her', () => {
    expect(followUp(summary(), verified, now)).toEqual([]);
  });

  it('asks a host to answer each waiting request, with the hours left', () => {
    const todos = followUp(
      summary({
        mode: 'host',
        host: host({ waiting: [waitingRequest('s1', '2027-01-05T23:00:00Z')] }),
      }),
      verified,
      now,
    );
    expect(todos).toEqual([
      expect.objectContaining({
        kind: 'answerStay',
        href: '/account/hosting/stays/s1',
        name: 'Layla',
        hours: 14,
      }),
    ]);
  });

  it('puts the side she leads with first', () => {
    const question = {
      stay: { id: 'q1', question: { text: 'Do you smoke?', askedAt: '2027-01-04T10:00:00Z' } },
      status: 'question',
      listing: { title: 'Guesthouse', host: { firstName: 'Hatice' } },
    };
    const both = {
      host: host({ waiting: [waitingRequest('s1', '2027-01-06T09:00:00Z')] }),
      sentStays: [question] as unknown as AccountSummary['sentStays'],
    };
    const kinds = (mode: AccountSummary['mode']) =>
      followUp(summary({ mode, ...both }), verified, now).map((t) => t.kind);
    expect(kinds('host')).toEqual(['answerStay', 'answerQuestion']);
    expect(kinds('traveler')).toEqual(['answerQuestion', 'answerStay']);
  });

  it('does not ask again about a question she answered', () => {
    const answered = {
      stay: { id: 'q1', question: { text: 'Hi', askedAt: '', answer: 'Yes' } },
      status: 'question',
      listing: { title: 'Guesthouse', host: { firstName: 'Hatice' } },
    };
    const todos = followUp(
      summary({ sentStays: [answered] as unknown as AccountSummary['sentStays'] }),
      verified,
      now,
    );
    expect(todos.map((t) => t.kind)).not.toContain('answerQuestion');
  });

  it('groups join requests by event', () => {
    const event = { event: { id: 'walk', title: 'Halal food walk' } };
    const request = (memberId: string) => ({ event, request: { rsvp: { memberId } } });
    const todos = followUp(
      summary({
        mode: 'organizer',
        organizing: [event] as unknown as AccountSummary['organizing'],
        eventRequests: [request('a'), request('b')] as unknown as AccountSummary['eventRequests'],
      }),
      verified,
      now,
    );
    expect(todos).toEqual([
      expect.objectContaining({ kind: 'eventRequests', count: 2, href: '/events/walk/attendees' }),
    ]);
  });

  it('asks a new member to verify and add a photo, but not while her check is with a person', () => {
    const fresh = { tier: 'pending', verification: 'none', photo: undefined } as const;
    expect(followUp(summary(), fresh, now).map((t) => t.kind)).toEqual(['verify', 'photo']);
    const sent = { ...fresh, verification: 'pending' } as const;
    expect(followUp(summary(), sent, now).map((t) => t.kind)).toEqual(['photo']);
  });

  it('asks for a trusted contact only when she has a stay to share', () => {
    const none = summary({ trustedContacts: 0 });
    expect(followUp(none, verified, now)).toEqual([]);
    const travelling = summary({
      trustedContacts: 0,
      nextStay: {} as AccountSummary['nextStay'],
    });
    expect(followUp(travelling, verified, now).map((t) => t.kind)).toEqual(['contacts']);
  });
});
