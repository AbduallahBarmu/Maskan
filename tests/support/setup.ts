import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { sampleListingRecords } from '@/server/db/sample';
import { sampleAdminRecords } from '@/server/db/sample/admin';
import { events, eventsHeldBefore, noShows, rsvps } from '@/server/db/sample/events';
import { members } from '@/server/db/sample/members';
import { blocks, threads } from '@/server/db/sample/messages';
import { plans } from '@/server/db/sample/plans';
import { appeals, reports } from '@/server/db/sample/reports';
import { reviews } from '@/server/db/sample/reviews';
import { tripShares, trustedContacts } from '@/server/db/sample/safety';
import { addresses, otherGuestsDates, stays } from '@/server/db/sample/stays';
import { memoryAdminStore, setAdminStore } from '@/server/store/admin';
import { memoryAlertStore, setAlertStore } from '@/server/store/alerts';
import { memoryEventStore, setEventStore } from '@/server/store/events';
import { memoryListingStore, setListingStore } from '@/server/store/listings';
import { memoryMemberStore, setMemberStore } from '@/server/store/members';
import { memoryMessageStore, setMessageStore } from '@/server/store/messages';
import { memoryAnnouncementStore, setAnnouncementStore } from '@/server/store/announcements';
import { memoryNoticeStore, setNoticeStore } from '@/server/store/notices';
import { memoryPlanStore, setPlanStore } from '@/server/store/plans';
import { memoryReportStore, setReportStore } from '@/server/store/reports';
import { memoryReviewStore, setReviewStore } from '@/server/store/reviews';
import { memorySavedStore, setSavedStore } from '@/server/store/saved';
import { memorySafetyStore, setSafetyStore } from '@/server/store/safety';
import { memoryStayStore, setStayStore } from '@/server/store/stays';

afterEach(() => cleanup());

// Unit tests keep their data in memory, from the sample data; the database stores have
// their own tests in tests/db. Each test file starts from a fresh copy.
setMemberStore(memoryMemberStore(members));
setListingStore(memoryListingStore(sampleListingRecords(), addresses));
setStayStore(memoryStayStore(stays, otherGuestsDates));
setPlanStore(memoryPlanStore(plans));
setEventStore(memoryEventStore(events, rsvps, noShows, eventsHeldBefore));
setMessageStore(memoryMessageStore(threads, blocks));
setSafetyStore(memorySafetyStore(trustedContacts, tripShares));
setReviewStore(memoryReviewStore(reviews));
setReportStore(memoryReportStore(reports, appeals));
setSavedStore(memorySavedStore());
setAlertStore(memoryAlertStore());
setNoticeStore(memoryNoticeStore());
setAnnouncementStore(memoryAnnouncementStore());
setAdminStore(memoryAdminStore(sampleAdminRecords()));
