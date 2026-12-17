import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { sampleListingRecords } from '@/server/db/sample';
import { members } from '@/server/db/sample/members';
import { addresses, otherGuestsDates, stays } from '@/server/db/sample/stays';
import { memoryListingStore, setListingStore } from '@/server/store/listings';
import { memoryMemberStore, setMemberStore } from '@/server/store/members';
import { memoryStayStore, setStayStore } from '@/server/store/stays';

afterEach(() => cleanup());

// Unit tests keep their data in memory, from the sample data; the database stores have
// their own tests in tests/db. Each test file starts from a fresh copy.
setMemberStore(memoryMemberStore(members));
setListingStore(memoryListingStore(sampleListingRecords(), addresses));
setStayStore(memoryStayStore(stays, otherGuestsDates));
