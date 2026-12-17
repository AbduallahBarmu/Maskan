import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import {
  appeal,
  canAct,
  fileReport,
  getAppeal,
  getMyReport,
  getMyReports,
  standingOf,
} from '@/server/services/reports';

const member = (id: string) => members.find((m) => m.id === id)!;
const layla = member('member-layla');
const now = new Date();

describe('fileReport', () => {
  it('files a report about a listing and lists it for her', async () => {
    const result = await fileReport(
      layla,
      { kind: 'listing', listingId: 'family-spare-room' },
      'rules',
      'Smoking inside.',
      now,
    );
    expect(result).toMatchObject({ ok: true, urgent: false });
    const mine = await getMyReports(layla.id);
    expect(mine[0].report.category).toBe('rules');
    expect(await getMyReport(layla.id, mine[0].report.id)).not.toBeNull();
    expect(await getMyReport('member-maryam', mine[0].report.id)).toBeNull();
    // A non-urgent report does not hold the host.
    expect(standingOf(member('member-zeynep'))).toBe('active');
  });

  it('refuses herself, unknown targets and long details', async () => {
    expect(
      await fileReport(layla, { kind: 'member', memberId: layla.id }, 'spam', '', now),
    ).toEqual({ ok: false, reason: 'self' });
    expect(
      await fileReport(layla, { kind: 'member', memberId: 'member-nobody' }, 'spam', '', now),
    ).toEqual({ ok: false, reason: 'notFound' });
    expect(await fileReport(layla, { kind: 'general' }, 'other', 'x'.repeat(5000), now)).toEqual({
      ok: false,
      reason: 'tooLong',
    });
  });

  it('holds the account on an urgent report, until an appeal is heard', async () => {
    const aisha = member('member-aisha');
    const result = await fileReport(
      layla,
      { kind: 'member', memberId: aisha.id },
      'safety',
      'She made me feel unsafe.',
      now,
    );
    expect(result).toMatchObject({ ok: true, urgent: true });
    expect(standingOf(aisha)).toBe('onHold');
    expect(canAct(aisha)).toBe(false);

    expect((await appeal(aisha, 'This is a mistake.', now)).ok).toBe(true);
    expect((await getAppeal(aisha.id))?.text).toBe('This is a mistake.');
    expect(await appeal(aisha, 'Again', now)).toMatchObject({ ok: false });
  });

  it('does not let an active member appeal', async () => {
    expect(await appeal(member('member-sena'), 'Why?', now)).toMatchObject({ ok: false });
  });
});
