'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { ListingDraft } from '@/types/hosting';
import type { DeclineReason, HostCancelReason } from '@/types/stay';
import { mockLatency } from '../mock/latency';
import {
  acceptRequest,
  askGuest,
  cancelAsHost,
  createDraft,
  declineRequest,
  saveDraft,
  removeListing,
  setPaused,
  submitForReview,
  toggleDay,
} from '../services/hosting';
import { getActingMember, getHostingMember } from '../services/session';

/**
 * Host actions. The host is always read on the server, and each service checks the
 * listing or stay is hers before changing anything.
 */

async function hostId() {
  return (await getHostingMember()).id;
}

/** Accepting, asking and listing are hosting: not while her account is on hold. */
async function actingHostId() {
  return (await getActingMember('host')).id;
}

function refreshStay(stayId: string) {
  revalidatePath(routes.hosting);
  revalidatePath(routes.hostingCalendar);
  revalidatePath(routes.hostingStay(stayId));
  revalidatePath(routes.myStays);
  revalidatePath(routes.stay(stayId));
}

function refreshListing(id: string) {
  revalidatePath(routes.hosting);
  revalidatePath(routes.hostingListings);
  revalidatePath(routes.hostingListing(id));
  revalidatePath(routes.hostingCalendar);
}

export async function acceptAction(stayId: string) {
  await mockLatency();
  const result = await acceptRequest(await actingHostId(), stayId, new Date());
  if (result.ok) refreshStay(stayId);
  return result;
}

export async function declineAction(stayId: string, reason: DeclineReason) {
  await mockLatency();
  const result = await declineRequest(await hostId(), stayId, reason, new Date());
  if (result.ok) refreshStay(stayId);
  return result;
}

export async function askAction(stayId: string, question: string) {
  await mockLatency();
  const result = await askGuest(await actingHostId(), stayId, question, new Date());
  if (result.ok) refreshStay(stayId);
  return result;
}

export async function hostCancelAction(stayId: string, reason: HostCancelReason, note: string) {
  await mockLatency();
  const result = await cancelAsHost(await hostId(), stayId, reason, note, new Date());
  if (result.ok) refreshStay(stayId);
  return result;
}

export async function createDraftAction(): Promise<{ id: string }> {
  await mockLatency(300);
  const listing = await createDraft(await actingHostId());
  revalidatePath(routes.hostingListings);
  return { id: listing.id };
}

export async function saveDraftAction(id: string, draft: ListingDraft) {
  await mockLatency(400);
  const result = await saveDraft(await hostId(), id, draft);
  if (result.ok) refreshListing(id);
  return result.ok ? { ok: true as const, stepsDone: result.listing.stepsDone } : result;
}

export async function submitListingAction(id: string) {
  await mockLatency();
  const result = await submitForReview(await actingHostId(), id, new Date());
  if (result.ok) refreshListing(id);
  return { ok: result.ok };
}

export async function removeListingAction(id: string) {
  await mockLatency(300);
  const result = await removeListing(await hostId(), id, new Date());
  if (result.ok) {
    if (result.listingId) revalidatePath(routes.listing(result.listingId));
    revalidatePath(routes.hostingListings);
    revalidatePath(routes.home);
    revalidatePath(routes.search);
  }
  return result;
}

export async function setPausedAction(id: string, paused: boolean) {
  await mockLatency(300);
  const result = await setPaused(await hostId(), id, paused);
  if (result.ok) {
    refreshListing(id);
    // Search and the landing page are static: rebuild them without this listing.
    revalidatePath(routes.home);
    revalidatePath(routes.search);
  }
  return { ok: result.ok };
}

export async function toggleDayAction(id: string, date: string) {
  await mockLatency(200);
  const result = await toggleDay(await hostId(), id, date, new Date());
  if (result.ok) revalidatePath(routes.hostingCalendar);
  return { ok: result.ok };
}
