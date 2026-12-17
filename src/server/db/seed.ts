import { hashPassword } from 'better-auth/crypto';
import { contactKind, normaliseContact } from '@/lib/account-rules';
import { sampleListingRecords } from './sample';
import { members, samplePasswords } from './sample/members';
import { eventsHeldBefore, events as sampleEvents, rsvps as sampleRsvps } from './sample/events';
import { plans as samplePlans } from './sample/plans';
import { addresses, otherGuestsDates, stays as sampleStays } from './sample/stays';
import type { Db } from './connect';
import * as t from './schema';

/**
 * Fills an empty database with the design's sample data: the members and test accounts,
 * Maryam's, Zeynep's, Hatice's and Sena's listings, the sample stays, travel plans and
 * events. The same ids as
 * the unit tests' in-memory data (src/server/db/sample), so both see the same women and rooms.
 * The five test accounts (TEST_ACCOUNTS) get their sample passwords, hashed as real ones.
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

    // ----- Listings: each with its address, one room and its price, photo and features
    for (const { host, listing } of sampleListingRecords()) {
      const d = host.draft;
      const { closedDates, ...draft } = d;
      await tx.insert(t.listings).values({
        id: host.id,
        hostId: host.hostId,
        title: listing?.title ?? d.title,
        description: d.description,
        roomSummary: listing?.roomSummary ?? '',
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
          neighbourhood: listing.neighbourhood,
          city: listing.city,
        });
        const features = [
          listing.prayerSpace && { feature: 'prayerSpace', value: 'yes' },
          listing.halalKitchen && { feature: 'halalKitchen', value: 'yes' },
          { feature: 'masjidMinutes', value: String(listing.masjidMinutes) },
        ].filter((f): f is { feature: string; value: string } => !!f);
        await tx
          .insert(t.listingFeatures)
          .values(features.map((f) => ({ listingId: host.id, ...f })));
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
  });
}

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
