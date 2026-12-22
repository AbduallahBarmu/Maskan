import { describe, expect, it } from 'vitest';
import { adminStore } from '@/server/store/admin';
import { events } from '@/server/db/sample/events';
import { listingStore } from '@/server/store/listings';
import { members } from '@/server/db/sample/members';
import { appeals, reports } from '@/server/db/sample/reports';
import { ban, liftEndedHolds, putOnHold, reverseBan } from '@/server/services/admin/accounts';
import { decideAppeal } from '@/server/services/admin/appeals';
import { decideDispute } from '@/server/services/admin/bookings';
import { addTriggerWord, chatOpenFor, chatView, clearFlag } from '@/server/services/admin/content';
import { getQueueCounts } from '@/server/services/admin/core';
import { decideListing, LISTING_CHECKS } from '@/server/services/admin/listings';
import { closeCase, getCase, getReportRows } from '@/server/services/admin/reports';
import { decideEvent, takeDownPost } from '@/server/services/admin/posts';
import { changeTier, deleteForMember, getUsers } from '@/server/services/admin/users';
import { decideIdCheck } from '@/server/services/admin/verifications';
import { getEvents } from '@/server/services/events';
import { sendMessage } from '@/server/services/messages';
import { getPlans } from '@/server/services/plans';
import type { StaffMember } from '@/types/admin';
import type { ListingDraft } from '@/types/hosting';

const now = new Date();
const supervisor: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia K.',
  role: 'supervisor',
  dutyUntil: '17:00',
};
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};
const member = (id: string) => members.find((m) => m.id === id)!;
const hold = {
  length: 'review' as const,
  reason: 'report' as const,
  message: 'On hold.',
  signOut: true,
  hideContent: true,
};

describe('the report queue', () => {
  it('puts urgent reports first and keeps a 4 hour clock on them', async () => {
    const rows = await getReportRows('open', supervisor.id, now);
    const firstNormal = rows.findIndex((r) => r.priority !== 'urgent');
    expect(rows.slice(0, firstNormal).every((r) => r.priority === 'urgent')).toBe(true);
    expect(rows[0].left?.minutes).toBeLessThanOrEqual(240);
  });

  it('shows the case with the reported words, never to the reported account', async () => {
    const view = await getCase('report-3', now);
    expect(view?.subject?.member.id).toBe('member-selin');
    expect(view?.quote).toBeTruthy();
    expect(view?.history[0].kind).toBe('received');
  });

  it('closing tells the reporter, and the case leaves the open queue', async () => {
    expect((await closeCase(moderator, 'report-6', 'noRuleBroken', now)).ok).toBe(true);
    expect(reports.find((r) => r.id === 'report-6')?.status).toBe('dismissed');
    expect((await getCase('report-6', now))?.history.at(-1)?.kind).toBe('toldReporter');
    expect((await closeCase(moderator, 'report-6', 'actionTaken', now)).ok).toBe(false);
  });
});

describe('holds and bans', () => {
  it('a moderator holds; the hold hides her plans and events', async () => {
    const before = (await getEvents('member-layla', {}, now)).length;
    expect((await putOnHold(moderator, 'member-maryam', hold, now)).ok).toBe(true);
    expect(member('member-maryam').standing).toBe('onHold');
    expect((await adminStore().decision('hold', 'member-maryam'))?.by).toBe('staff-moderator');
    expect((await getEvents('member-layla', {}, now)).length).toBeLessThan(before);
  });

  it('a 7-day hold ends on its own once its end date passes, logged as Maskan', async () => {
    const week = { ...hold, length: 'days7' as const };
    expect((await putOnHold(moderator, 'member-noor', week, now)).ok).toBe(true);
    const sixDays = new Date(now.getTime() + 6 * 86_400_000);
    expect(await liftEndedHolds(sixDays)).toBe(0);
    expect(member('member-noor').standing).toBe('onHold');
    const eightDays = new Date(now.getTime() + 8 * 86_400_000);
    expect(await liftEndedHolds(eightDays)).toBe(1);
    expect(member('member-noor').standing).toBe('active');
    expect(await adminStore().decision('hold', 'member-noor')).toBeUndefined();
    expect((await adminStore().auditLog()).at(-1)).toMatchObject({
      staffId: 'system',
      action: 'liftHold',
      about: 'Noor',
    });
    // Run again: nothing left to lift.
    expect(await liftEndedHolds(eightDays)).toBe(0);
  });

  it('a hold until review never ends on its own', async () => {
    expect(await liftEndedHolds(new Date(now.getTime() + 365 * 86_400_000))).toBe(0);
    expect(member('member-maryam').standing).toBe('onHold');
  });

  it('only a supervisor bans, and only with BAN typed', async () => {
    const input = { reason: 'fraud' as const, blockIdentity: true, confirm: 'BAN' };
    expect(await ban(moderator, 'member-selin', input, now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await ban(supervisor, 'member-selin', { ...input, confirm: 'ban it' }, now)).toEqual({
      ok: false,
      reason: 'confirm',
    });
    expect((await ban(supervisor, 'member-selin', input, now)).ok).toBe(true);
    expect(member('member-selin').standing).toBe('banned');
    expect((await adminStore().auditLog()).at(-1)).toMatchObject({
      staffId: 'staff-admin',
      action: 'ban',
      about: 'Selin',
    });
  });

  it('the supervisor who banned cannot reverse her own ban', async () => {
    expect((await reverseBan(supervisor, 'member-selin', false, now)).ok).toBe(false);
    expect(await adminStore().decision('ban', 'member-selin')).toBeDefined();
  });
});

describe('appeals', () => {
  it('a moderator cannot reverse a ban; another supervisor can', async () => {
    expect(await decideAppeal(moderator, 'appeal-1', 'lift', now)).toEqual({
      ok: false,
      reason: 'supervisor',
    });
    expect((await decideAppeal(supervisor, 'appeal-1', 'warning', now)).ok).toBe(true);
    expect(member('member-rania').standing).toBe('active');
    expect(appeals.find((a) => a.memberId === 'member-rania')?.decision).toBe('warning');
  });
});

describe('ID checks', () => {
  it('approving verifies her; rejecting needs a message and counts the try', async () => {
    expect((await decideIdCheck(moderator, 'idc-nur', { kind: 'approve' }, now)).ok).toBe(true);
    expect(member('member-nur')).toMatchObject({ verification: 'verified', tier: 'verified' });
    expect(
      await decideIdCheck(
        moderator,
        'idc-dina',
        { kind: 'reject', reason: 'unreadable', message: ' ' },
        now,
      ),
    ).toEqual({ ok: false, reason: 'message' });
    await decideIdCheck(
      moderator,
      'idc-dina',
      { kind: 'reject', reason: 'unreadable', message: 'Try again.' },
      now,
    );
    expect((await adminStore().idChecks()).find((c) => c.id === 'idc-dina')).toMatchObject({
      status: 'rejected',
      rejections: 2,
    });
    expect((await decideIdCheck(moderator, 'idc-dina', { kind: 'approve' }, now)).ok).toBe(false);
  });
});

describe('listings in review', () => {
  it('approves only with every check ticked', async () => {
    expect(
      await decideListing(
        moderator,
        'hl-zeynep-balcony',
        { kind: 'approve', checks: ['photos'] },
        now,
      ),
    ).toEqual({ ok: false, reason: 'checks' });
    expect(
      (
        await decideListing(
          moderator,
          'hl-zeynep-balcony',
          { kind: 'approve', checks: [...LISTING_CHECKS] },
          now,
        )
      ).ok,
    ).toBe(true);
    expect((await listingStore().get('hl-zeynep-balcony'))?.host.state).toBe('live');
  });

  it('asks for changes with at least one fix she can read', async () => {
    const changes = { kind: 'changes' as const, fixes: ['', ' '], message: 'Almost.' };
    expect(await decideListing(moderator, 'hl-hatice-roof', changes, now)).toEqual({
      ok: false,
      reason: 'fixes',
    });
    await decideListing(moderator, 'hl-hatice-roof', { ...changes, fixes: ['Crop photo 2'] }, now);
    expect((await listingStore().get('hl-hatice-roof'))?.host).toMatchObject({
      state: 'changesNeeded',
      fixes: ['Crop photo 2'],
    });
  });
});

describe('members', () => {
  it('lists members only, with contact masked', async () => {
    const rows = await getUsers({}, now);
    expect(rows.some((r) => r.member.roles.includes('admin'))).toBe(false);
    expect(rows.every((r) => r.contact.includes('•'))).toBe(true);
    expect((await getUsers({ status: 'banned' }, now)).every((r) => r.status === 'banned')).toBe(
      true,
    );
  });

  it('Trusted needs a passed ID check and a reason', async () => {
    expect(await changeTier(supervisor, 'member-dina', 'trusted', 'Good stays', now)).toEqual({
      ok: false,
      reason: 'notVerified',
    });
    expect(await changeTier(supervisor, 'member-layla', 'trusted', ' ', now)).toEqual({
      ok: false,
      reason: 'empty',
    });
  });

  it('only a supervisor deletes an account', async () => {
    expect(await deleteForMember(moderator, 'member-nur', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
  });
});

describe('flagged content and rules', () => {
  it('a chat opens only when flagged, reported or disputed, and only after a logged read', async () => {
    expect(await chatView('thread-selin')).not.toBeNull();
    expect(await chatOpenFor(moderator.id, 'thread-selin', now)).toBe(false);
  });

  it('only a supervisor adds words or marks a phrase never to flag', async () => {
    expect(await addTriggerWord(moderator, 'secret meeting', now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect((await addTriggerWord(supervisor, 'secret meeting', now)).ok).toBe(true);
    expect((await adminStore().rules()).triggerWords).toContain('secret meeting');
    expect(await clearFlag(moderator, 'thread-selin', 'selin-gift', true, now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
  });

  it('new messages use the trigger words, and a threat pauses the sender', async () => {
    const sent = await sendMessage(
      'member-layla',
      'thread-1057',
      'Lets plan a secret meeting',
      now,
    );
    expect(sent.ok && sent.message.flags).toEqual(['trigger']);
    await sendMessage('member-layla', 'thread-1057', 'You will regret this', now);
    expect(member('member-layla').standing).toBe('onHold');
    expect((await adminStore().decision('hold', 'member-layla'))?.by).toBe('system');
  });

  it('a plan taken down leaves the plan list, and its reports close', async () => {
    expect((await takeDownPost(moderator, 'plan', 'konya-ankara', 'Not a real trip', now)).ok).toBe(
      true,
    );
    expect(
      (await getPlans('member-aisha', {}, now)).some((p) => p.plan.id === 'konya-ankara'),
    ).toBe(false);
    expect(reports.find((r) => r.id === 'report-4')?.status).toBe('resolved');
  });

  it("an organizer's first event goes live or is rejected with a reason", async () => {
    const event = events[0];
    event.state = 'underReview';
    expect(await decideEvent(moderator, event.id, false, ' ', now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect((await decideEvent(moderator, event.id, true, '', now)).ok).toBe(true);
    expect(event.state).toBe('live');
  });
});

describe('disputes', () => {
  it('records the outcome once, with a message to both', async () => {
    const decision = {
      outcome: 'hostBroke' as const,
      incident: true,
      recheckListing: true,
      message: '',
    };
    expect(await decideDispute(supervisor, 'dsp-0995', decision, now)).toEqual({
      ok: false,
      reason: 'message',
    });
    expect(
      (await decideDispute(supervisor, 'dsp-0995', { ...decision, message: 'We looked.' }, now)).ok,
    ).toBe(true);
    expect(
      (await decideDispute(supervisor, 'dsp-0995', { ...decision, message: 'Again.' }, now)).ok,
    ).toBe(false);
  });
});

describe('queue counts', () => {
  it('count what waits for a person', async () => {
    const counts = await getQueueCounts();
    const waiting = (await adminStore().idChecks()).filter((c) => c.status === 'waiting');
    expect(counts.idChecks).toBe(waiting.length);
    expect(counts.urgentReports).toBeGreaterThanOrEqual(0);
  });
});

/** A sample listing's working copy, filled in as the editor's last step requires. */
const ready = (draft: ListingDraft): ListingDraft => ({
  ...draft,
  roomType: draft.roomType ?? 'private',
  bathroom: draft.bathroom ?? 'shared',
  womenOnly: draft.womenOnly ?? 'full',
  description: draft.description || 'A bright room.',
  photos: draft.photos.length >= 5 ? draft.photos : ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'],
  free: true,
  why: 'reward',
  cancellation: draft.cancellation ?? 'flexible',
});

describe('changes to a live listing', () => {
  it('wait for a moderator while the listing stays live, then go out on approval', async () => {
    const { saveDraft, submitForReview } = await import('@/server/services/hosting');
    const record = (await listingStore().all()).find(
      (r) => r.host.listingId === 'guesthouse-sultanahmet',
    )!;
    const { id, hostId } = record.host;
    const draft = ready({ ...record.host.draft, title: 'Guesthouse room, now with a desk' });
    expect(record.host.state).toBe('live');
    expect((await saveDraft(hostId, id, draft)).ok).toBe(true);
    expect((await submitForReview(hostId, id, now)).ok).toBe(true);
    let host = (await listingStore().get(id))!.host;
    expect(host.state).toBe('live');
    expect(host.submittedAt).toBe(now.toISOString());
    // While they wait she cannot change them again, nor send them twice.
    expect((await saveDraft(hostId, id, draft)).ok).toBe(false);
    expect((await submitForReview(hostId, id, now)).ok).toBe(false);
    expect((await getQueueCounts()).listings).toBeGreaterThan(0);

    // Asking for changes keeps it live, and she can edit again.
    await decideListing(
      moderator,
      id,
      { kind: 'changes', fixes: ['Show the desk'], message: '' },
      now,
    );
    host = (await listingStore().get(id))!.host;
    expect(host).toMatchObject({ state: 'live', fixes: ['Show the desk'] });
    expect(host.submittedAt).toBeUndefined();
    expect((await saveDraft(hostId, id, draft)).ok).toBe(true);

    // Sent again and approved: still live, nothing waiting.
    await submitForReview(hostId, id, now);
    expect(
      (await decideListing(moderator, id, { kind: 'approve', checks: [...LISTING_CHECKS] }, now))
        .ok,
    ).toBe(true);
    host = (await listingStore().get(id))!.host;
    expect(host.state).toBe('live');
    expect(host.submittedAt).toBeUndefined();
    expect(host.fixes).toBeUndefined();
  });

  it('a paused listing stays paused when its changes are approved or declined', async () => {
    const { saveDraft, setPaused, submitForReview } = await import('@/server/services/hosting');
    const record = (await listingStore().all()).find(
      (r) => r.host.listingId === 'room-near-university',
    )!;
    const { id, hostId } = record.host;
    await setPaused(hostId, id, true);
    await saveDraft(
      hostId,
      id,
      ready({ ...record.host.draft, description: 'Now with a sea view desk.' }),
    );
    await submitForReview(hostId, id, now);
    await decideListing(moderator, id, { kind: 'reject', reason: 'Photos do not match.' }, now);
    expect((await listingStore().get(id))!.host).toMatchObject({
      state: 'paused',
      rejectionReason: 'Photos do not match.',
    });
    await submitForReview(hostId, id, now);
    await decideListing(moderator, id, { kind: 'approve', checks: [...LISTING_CHECKS] }, now);
    expect((await listingStore().get(id))!.host.state).toBe('paused');
  });
});
