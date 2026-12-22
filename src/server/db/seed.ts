import { sql } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { contactKind, normaliseContact } from '@/lib/account-rules';
import { countryOf, isStayCity, streetOf } from '@/lib/places';
import type { Amenity } from '@/types/hosting';
import { sampleListingRecords } from './sample';
import { members, samplePasswords } from './sample/members';
import { eventsHeldBefore, events as sampleEvents, rsvps as sampleRsvps } from './sample/events';
import { blocks as sampleBlocks, threads as sampleThreads } from './sample/messages';
import { plans as samplePlans } from './sample/plans';
import { appeals as sampleAppeals, reports as sampleReports } from './sample/reports';
import { reviews as sampleReviews } from './sample/reviews';
import { tripShares as sampleShares, trustedContacts as sampleContacts } from './sample/safety';
import { addresses, otherGuestsDates, stays as sampleStays } from './sample/stays';
import type { Db } from './connect';
import * as t from './schema';
import { toAppealRow as appealRow, toReportRow as reportRow } from '../store/reports-db';
import { toRow as reviewRow } from '../store/reviews-db';
import { caseEventRows, decisionRow, disputeRow, idCheckRow, shiftRow } from '../store/admin-db';
import { sampleAdminRecords } from './sample/admin';

/**
 * Fills an empty database with the design's sample data: the members and test accounts,
 * Maryam's, Zeynep's, Hatice's and Sena's listings, the sample stays, travel plans,
 * events, chats, trusted contacts, Trip Share links, reviews, reports, appeals and the
 * admin console's records. The same ids as
 * the unit tests' in-memory data (src/server/db/sample), so both see the same women and rooms.
 * The test accounts (TEST_ACCOUNTS) get their sample passwords, hashed as real ones.
 */
export async function seed(db: Db) {
  // Hashing is slow on purpose, so do it before the transaction.
  const passwords = await Promise.all(
    Object.entries(samplePasswords).map(async ([contact, password]) => ({
      contact: normaliseContact(contact),
      hash: await hashPassword(password),
    })),
  );
  await db.transaction(async (tx) => {
    // ----- Members and staff
    const contacts = members.map((m) => {
      const contact = normaliseContact(m.contact);
      const email = contactKind(contact) === 'email';
      return {
        id: m.id,
        name: m.firstName,
        ...(m.deletedAt
          ? {}
          : email
            ? { email: contact, emailVerified: true }
            : { phone: contact, phoneVerified: true }),
        standing: m.standing ?? 'active',
        tier: m.tier,
        tierSince: m.checkedOn ? new Date(m.checkedOn) : null,
        verification: m.verification,
        checkedOn: m.checkedOn ?? null,
        birthDate: m.birthDate || null,
        guidelinesAgreedAt: new Date(m.memberSince),
        createdAt: new Date(m.memberSince),
        deletedAt: m.deletedAt ? new Date(m.deletedAt) : null,
      };
    });
    await tx.insert(t.users).values(contacts);
    await tx.insert(t.profiles).values(
      members.map((m) => ({
        userId: m.id,
        firstName: m.firstName,
        bio: m.bio,
        languages: m.languages,
        city: m.city,
        homeCity: m.homeCity ?? null,
        photoKey: m.photo ?? null,
        prayerFoodNeeds: m.prayerFoodNeeds ?? null,
        hostingNote: m.hostingNote ?? null,
        completedStays: m.completedStays,
        wearsHijab: m.wearsHijab ?? false,
      })),
    );
    const byContact = new Map(members.map((m) => [normaliseContact(m.contact), m.id]));
    await tx.insert(t.accounts).values(
      passwords.map(({ contact, hash }) => {
        const userId = byContact.get(contact);
        if (!userId) throw new Error(`No sample member for ${contact}`);
        return { userId, accountId: userId, providerId: 'credential', password: hash };
      }),
    );
    await tx
      .insert(t.userRoles)
      .values(members.flatMap((m) => m.roles.map((role) => ({ userId: m.id, role }))));
    const checked = members.flatMap((m) =>
      m.verification === 'none'
        ? []
        : [
            {
              userId: m.id,
              vendor: 'sample',
              status: m.verification,
              decidedAt: m.checkedOn ? new Date(m.checkedOn) : null,
            },
          ],
    );
    if (checked.length > 0) await tx.insert(t.verifications).values(checked);

    // ----- Listings: each with its address, one room and its price, photo and features.
    // A second apart, in the sample's order, so search lists them the same way every time.
    const sampleRecords = sampleListingRecords();
    for (const [i, { host, listing }] of sampleRecords.entries()) {
      const d = host.draft;
      const { closedDates, ...draft } = d;
      await tx.insert(t.listings).values({
        id: host.id,
        hostId: host.hostId,
        createdAt: new Date(Date.now() - (sampleRecords.length - i) * 1000),
        title: listing?.title ?? d.title,
        description: d.description,
        roomSummary: listing?.roomSummary ?? '',
        stayType: listing ? (listing.stayType ?? null) : null,
        homeType:
          listing?.homeType ??
          (d.womenOnly === 'scheduled'
            ? 'women-only-scheduled'
            : d.womenOnly
              ? 'women-only'
              : null),
        whoLivesHere: d.whoLivesHere,
        quietHours: d.quietHours,
        guestHours: d.guestHours,
        pets: listing?.pets ?? d.pets !== 'none',
        cancellation: listing?.cancellation ?? d.cancellation ?? 'moderate',
        instantBook: listing?.instantBook ?? d.booking === 'instant',
        trustedGuestsOnly: d.whoMayAsk === 'trusted',
        minNights: d.minNights,
        maxNights: d.maxNights,
        status: host.state,
        draft,
        stepsDone: host.stepsDone,
        publishedAt: listing ? new Date(listing.host.checkedOn) : null,
        availableFrom: listing?.availableFrom ?? null,
        masjidMinutes: listing?.masjidMinutes ?? null,
        transportMinutes: listing?.transportMinutes ?? null,
        presentation: listing
          ? {
              keys: listing.keys,
              hostLanguages: listing.hostLanguages,
              mapArea: listing.mapArea,
              hostNames: listing.host.names,
              details: listing.details,
            }
          : null,
        fixes: host.fixes ?? null,
        rejectionReason: host.rejectionReason ?? null,
        decidedBy: host.rejectedBy ?? null,
        submittedAt: host.submittedAt ? new Date(host.submittedAt) : null,
      });
      if (listing) {
        await tx.insert(t.listingLocations).values({
          listingId: host.id,
          address:
            addresses[host.id] ??
            `[Street, building and door], ${listing.neighbourhood}, ${listing.city}`,
          street: addresses[host.id]
            ? streetOf(addresses[host.id], listing.neighbourhood, listing.city)
            : '[Street, building and door]',
          neighbourhood: listing.neighbourhood,
          city: listing.city,
          country: isStayCity(listing.city) ? countryOf(listing.city) : null,
        });
        const amenities = new Set<Amenity>(listing.amenities);
        if (listing.prayerSpace) amenities.add('prayerSpace');
        if (listing.halalKitchen) amenities.add('halalKitchen');
        if (amenities.size > 0) {
          await tx
            .insert(t.listingAmenities)
            .values([...amenities].map((amenity) => ({ listingId: host.id, amenity })));
        }
        await tx.insert(t.listingPhotos).values({
          listingId: host.id,
          storageKey: listing.photo.src,
          position: 0,
          alt: listing.photo.alt,
          status: 'approved',
        });
      }
      const roomId = `${host.id}-room`;
      await tx.insert(t.rooms).values({
        id: roomId,
        listingId: host.id,
        name: listing?.title ?? (d.title || 'Room'),
        maxGuests: listing?.maxGuests ?? 1,
        bathroom:
          d.bathroom ?? (listing?.roomSummary.includes('shared bathroom') ? 'shared' : 'private'),
      });
      const free = listing ? listing.price.amount === null : d.free;
      await tx.insert(t.prices).values({
        roomId,
        amount: free ? null : String(listing?.price.amount ?? d.amount ?? 0),
        currency: listing?.price.currency ?? d.currency,
        period: listing?.price.period ?? d.period,
      });
      for (const day of closedDates) {
        await tx.insert(t.availability).values({
          roomId,
          during: `[${day},${nextDay(day)})`,
          reason: 'hostBlocked',
        });
      }
    }
    // Nights other guests booked outside Maskan's sample stays, for instant book.
    for (const held of otherGuestsDates) {
      await tx.insert(t.availability).values({
        roomId: `${held.listingId}-room`,
        during: `[${held.checkIn},${held.checkOut})`,
        reason: 'booked',
      });
    }

    // ----- Booking requests and stays
    for (const s of sampleStays) {
      const roomId = `${s.listingId}-room`;
      await tx.insert(t.bookingRequests).values({
        id: s.id,
        reference: s.reference,
        guestId: s.guestId,
        listingId: s.listingId,
        roomId,
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        guests: s.guests,
        message: s.message,
        status: s.status,
        instant: s.instant,
        sentAt: new Date(s.sentAt),
        expiresAt: s.expiresAt ? new Date(s.expiresAt) : null,
        confirmedAt: s.confirmedAt ? new Date(s.confirmedAt) : null,
        clockRestarted: !!s.clockRestarted,
        questionText: s.question?.text ?? null,
        questionAskedAt: s.question ? new Date(s.question.askedAt) : null,
        questionAnswer: s.question?.answer ?? null,
        declineReason: s.declineReason ?? null,
        shareWithContacts: s.shareWithContacts,
        heldForReportId: s.heldForReport?.reportId ?? null,
        heldLeftMs: s.heldForReport?.leftMs ?? null,
      });
      if (s.confirmedAt) {
        await tx.insert(t.stays).values({
          requestId: s.id,
          arrivedAt: s.arrivedAt ? new Date(s.arrivedAt) : null,
          cancelledBy:
            s.status === 'cancelledByGuest'
              ? 'guest'
              : s.status === 'cancelledByHost'
                ? 'host'
                : null,
          hostCancelReason: s.hostCancelReason ?? null,
          guestAgreedTermsAt: s.termsAgreed?.guest ? new Date(s.termsAgreed.guest) : null,
          hostAgreedTermsAt: s.termsAgreed?.host ? new Date(s.termsAgreed.host) : null,
        });
      }
      // Confirmed and completed stays hold their nights; cancelled ones gave them back.
      if (s.status === 'confirmed' || s.status === 'completed') {
        await tx.insert(t.availability).values({
          roomId,
          during: `[${s.checkIn},${s.checkOut})`,
          reason: 'booked',
          requestId: s.id,
        });
      }
    }

    // Travel plans, with the women in each, in the order they asked.
    for (const plan of samplePlans) {
      await tx.insert(t.travelPlans).values({
        id: plan.id,
        posterId: plan.posterId,
        route: plan.route,
        startDate: plan.startDate,
        endDate: plan.endDate,
        purpose: plan.purpose,
        transport: plan.transport,
        companions: plan.companions,
        meetups: plan.meetups,
        description: plan.description,
        visibility: plan.visibility,
        places: plan.places,
        cancelled: plan.cancelled ?? false,
        state: plan.state,
        createdAt: new Date(plan.createdAt),
      });
      if (plan.members.length > 0) {
        await tx.insert(t.planMembers).values(
          plan.members.map((m, position) => ({
            planId: plan.id,
            memberId: m.memberId,
            status: m.status,
            role: m.role,
            message: m.message,
            requestedAt: new Date(m.requestedAt),
            position,
          })),
        );
      }
    }

    // Events, the answers to them, and the events organizers held before.
    for (const e of sampleEvents) {
      await tx.insert(t.events).values({
        ...e,
        endTime: e.endTime ?? null,
        rejectionReason: e.rejectionReason ?? null,
        rejectedBy: e.rejectedBy ?? null,
        createdAt: new Date(e.createdAt),
      });
      const answers = sampleRsvps.filter((r) => r.eventId === e.id);
      if (answers.length > 0) {
        await tx.insert(t.rsvps).values(
          answers.map((r, position) => ({
            eventId: r.eventId,
            memberId: r.memberId,
            status: r.status,
            at: new Date(r.at),
            checkedIn: r.checkedIn ?? null,
            askStillComing: r.askStillComing ?? false,
            position,
          })),
        );
      }
    }
    const records = Object.entries(eventsHeldBefore).map(([memberId, heldBefore]) => ({
      memberId,
      heldBefore,
    }));
    if (records.length > 0) await tx.insert(t.eventRecords).values(records);

    // Chats, in order, with who is in each and when she last read it.
    for (const thread of sampleThreads) {
      await tx.insert(t.threads).values({
        id: thread.id,
        kind: thread.kind,
        title: thread.title ?? null,
        stayId: thread.stayId ?? null,
      });
      const gone = Object.keys(thread.readAt).filter((id) => !thread.memberIds.includes(id));
      await tx.insert(t.threadMembers).values(
        [...thread.memberIds, ...gone].map((memberId, position) => ({
          threadId: thread.id,
          memberId,
          active: thread.memberIds.includes(memberId),
          readAt: thread.readAt[memberId] ? new Date(thread.readAt[memberId]) : null,
          position,
        })),
      );
      if (thread.messages.length > 0) {
        await tx.insert(t.messages).values(
          thread.messages.map((m) => ({
            id: m.id,
            threadId: thread.id,
            senderId: m.senderId,
            body: m.body,
            sentAt: new Date(m.sentAt),
            flags: m.flags ?? null,
            removedAt: m.removedAt ? new Date(m.removedAt) : null,
          })),
        );
      }
    }
    if (sampleBlocks.length > 0) await tx.insert(t.blocks).values(sampleBlocks);

    // Trusted contacts and Trip Share links.
    for (const [memberId, list] of Object.entries(sampleContacts)) {
      for (const [i, c] of list.entries()) {
        await tx.insert(t.trustedContacts).values({
          ...c,
          memberId,
          // In the order she added them.
          createdAt: new Date(Date.now() - (list.length - i) * 1000),
        });
      }
    }
    for (const share of sampleShares) {
      await tx.insert(t.tripShares).values({
        ...share,
        createdAt: new Date(share.createdAt),
        stoppedAt: share.stoppedAt ? new Date(share.stoppedAt) : null,
      });
    }

    // Reviews, reports and appeals. New reports are numbered after the sample ones.
    if (sampleReviews.length > 0) await tx.insert(t.reviews).values(sampleReviews.map(reviewRow));
    if (sampleReports.length > 0) await tx.insert(t.reports).values(sampleReports.map(reportRow));
    if (sampleAppeals.length > 0) await tx.insert(t.appeals).values(sampleAppeals.map(appealRow));
    if (sampleReports.length > 0) {
      await tx.execute(sql`select setval('report_numbers', ${sampleReports.length})`);
    }

    // The admin console: staff, case histories, holds and bans, ID checks, disputes,
    // moderation rules, notes and the audit log.
    const admin = sampleAdminRecords();
    await tx
      .insert(t.staff)
      .values(admin.staff.map((s) => ({ ...s, leftAt: s.leftAt ? new Date(s.leftAt) : null })));
    await tx.insert(t.staffShifts).values(admin.shifts.map(shiftRow));
    const history = Object.entries(admin.caseHistory).flatMap(([id, events]) =>
      caseEventRows(id, events),
    );
    if (history.length > 0) await tx.insert(t.caseEvents).values(history);
    for (const [id, staffId] of Object.entries(admin.assignments)) {
      await tx
        .update(t.reports)
        .set({ assignedTo: staffId })
        .where(sql`${t.reports.id} = ${id}`);
    }
    for (const id of admin.incidents) {
      await tx
        .update(t.reports)
        .set({ incident: true })
        .where(sql`${t.reports.id} = ${id}`);
    }
    const decisions = [
      ...Object.entries(admin.holds).map(([id, d]) => decisionRow('hold', id, d)),
      ...Object.entries(admin.bans).map(([id, d]) => decisionRow('ban', id, d)),
    ];
    if (decisions.length > 0) await tx.insert(t.accountDecisions).values(decisions);
    const warned = Object.entries(admin.warnings).flatMap(([memberId, texts]) =>
      texts.map((text) => ({ memberId, text })),
    );
    if (warned.length > 0) await tx.insert(t.warnings).values(warned);
    if (admin.idChecks.length > 0)
      await tx.insert(t.idChecks).values(admin.idChecks.map(idCheckRow));
    if (admin.disputes.length > 0)
      await tx.insert(t.disputes).values(admin.disputes.map(disputeRow));
    await tx.insert(t.moderationRules).values({
      id: 1,
      triggerWords: admin.rules.triggerWords,
      reviewAbove: admin.rules.reviewAbove,
      pauseAbove: admin.rules.pauseAbove,
    });
    if (admin.rules.neverFlag.length > 0) {
      await tx
        .insert(t.neverFlag)
        .values(admin.rules.neverFlag.map((n) => ({ ...n, at: new Date(n.at) })));
    }
    if (admin.notes.length > 0) {
      await tx.insert(t.staffNotes).values(admin.notes.map((n) => ({ ...n, at: new Date(n.at) })));
    }
    if (admin.auditLog.length > 0) {
      await tx
        .insert(t.auditLog)
        .values(
          admin.auditLog.map((e) => ({ ...e, at: new Date(e.at), reason: e.reason ?? null })),
        );
    }
  });
}

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
