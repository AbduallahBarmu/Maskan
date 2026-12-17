import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { sampleListingRecords } from '@/server/db/sample';
import { events, eventsHeldBefore, noShows, rsvps } from '@/server/db/sample/events';
import { members } from '@/server/db/sample/members';
import { plans } from '@/server/db/sample/plans';
import { addresses, otherGuestsDates, stays } from '@/server/db/sample/stays';
import { memoryEventStore, setEventStore } from '@/server/store/events';
import { memoryListingStore, setListingStore } from '@/server/store/listings';
import { memoryMemberStore, setMemberStore } from '@/server/store/members';
import { memoryPlanStore, setPlanStore } from '@/server/store/plans';
import { memoryStayStore, setStayStore } from '@/server/store/stays';

afterEach(() => cleanup());

// Unit tests keep their data in memory, from the sample data; the database stores have
// their own tests in tests/db. Each test file starts from a fresh copy.
setMemberStore(memoryMemberStore(members));
setListingStore(memoryListingStore(sampleListingRecords(), addresses));
setStayStore(memoryStayStore(stays, otherGuestsDates));
setPlanStore(memoryPlanStore(plans));
setEventStore(memoryEventStore(events, rsvps, noShows, eventsHeldBefore));
