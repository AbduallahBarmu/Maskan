import { hashPassword } from 'better-auth/crypto';
import { contactKind, normaliseContact } from '@/lib/account-rules';
import { hostListings } from '../mock/hosting';
import { listings as publicListings } from '../mock/listings';
import { members, samplePasswords } from '../mock/members';
import { addresses, stays as sampleStays } from '../mock/stays';
import type { Db } from './connect';
import * as t from './schema';

/**
 * Fills an empty database with the design's sample data: the members and test accounts,
 * Maryam's, Zeynep's, Hatice's and Sena's listings, and the sample stays. The same ids as
 * the sample data in src/server/mock, so pages and tests see the same women and rooms.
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

    // ----- Listings: a public listing joined with its host listing, or a host's draft
    const rows = [
      ...publicListings.map((l) => ({
        id: l.id,
        pub: l,
        host: hostListings.find((h) => h.listingId === l.id),
      })),
      ...hostListings
        .filter((h) => !h.listingId)
        .map((h) => ({ id: h.id, pub: undefined, host: h })),
    ];
    for (const { id, pub, host } of rows) {
      const d = host?.draft;
      await tx.insert(t.listings).values({
        id,
        hostId: pub?.host.memberId ?? host!.hostId,
        title: pub?.title ?? d?.title ?? '',
        description: d?.description ?? '',
        roomSummary: pub?.roomSummary ?? '',
        homeType:
          pub?.homeType ??
          (d?.womenOnly === 'scheduled'
            ? 'women-only-scheduled'
            : d?.womenOnly
              ? 'women-only'
              : null),
        whoLivesHere: d?.whoLivesHere ?? '',
        quietHours: d?.quietHours ?? '',
        guestHours: d?.guestHours ?? '',
        pets: pub?.pets ?? (d ? d.pets !== 'none' : false),
        cancellation: pub?.cancellation ?? d?.cancellation ?? 'moderate',
        instantBook: pub?.instantBook ?? d?.booking === 'instant',
        trustedGuestsOnly: d?.whoMayAsk === 'trusted',
        minNights: d?.minNights ?? 1,
        maxNights: d?.maxNights ?? 90,
        status: host?.state ?? 'live',
        fixes: host?.fixes ?? null,
        rejectionReason: host?.rejectionReason ?? null,
        submittedAt: host?.submittedAt ? new Date(host.submittedAt) : null,
      });
      if (pub) {
        await tx.insert(t.listingLocations).values({
          listingId: id,
          address:
            addresses[id] ?? `[Street, building and door], ${pub.neighbourhood}, ${pub.city}`,
          neighbourhood: pub.neighbourhood,
          city: pub.city,
        });
        const features = [
          pub.prayerSpace && { feature: 'prayerSpace', value: 'yes' },
          pub.halalKitchen && { feature: 'halalKitchen', value: 'yes' },
          { feature: 'masjidMinutes', value: String(pub.masjidMinutes) },
        ].filter((f): f is { feature: string; value: string } => !!f);
        await tx.insert(t.listingFeatures).values(features.map((f) => ({ listingId: id, ...f })));
        await tx.insert(t.listingPhotos).values({
          listingId: id,
          storageKey: pub.photo.src,
          position: 0,
          alt: pub.photo.alt,
          status: 'approved',
        });
      }
      const roomId = `${id}-room`;
      await tx.insert(t.rooms).values({
        id: roomId,
        listingId: id,
        name: pub?.title ?? d?.title ?? 'Room',
        maxGuests: pub?.maxGuests ?? 1,
        bathroom:
          d?.bathroom ?? (pub?.roomSummary.includes('shared bathroom') ? 'shared' : 'private'),
      });
      const free = pub ? pub.price.amount === null : d?.free;
      await tx.insert(t.prices).values({
        roomId,
        amount: free ? null : String(pub?.price.amount ?? d?.amount ?? 0),
        currency: pub?.price.currency ?? d?.currency ?? 'USD',
        period: pub?.price.period ?? d?.period ?? 'night',
      });
      for (const day of d?.closedDates ?? []) {
        await tx.insert(t.availability).values({
          roomId,
          during: `[${day},${nextDay(day)})`,
          reason: 'hostBlocked',
        });
      }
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
  });
}

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
