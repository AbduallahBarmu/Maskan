import { describe, expect, it } from 'vitest';
import { DISPUTE_HOURS, FLAGGED_HOURS } from '@/lib/admin-rules';
import { getFlagged } from '@/server/services/admin/content';
import { getDutyBoard, getPlatformNumbers } from '@/server/services/admin/overview';
import { inside } from '@/server/services/admin/reports';
import { getWork, groupOf, WORK_GROUPS } from '@/server/services/admin/work';
import { adminStore } from '@/server/store/admin';
import { reportStore } from '@/server/store/reports';
import type { StaffMember } from '@/types/admin';

const now = new Date();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const admin: StaffMember = {
  id: 'staff-admin',
  name: 'Nadia K.',
  role: 'owner',
  dutyUntil: '17:00',
};

describe('deadlines for disputes and flagged messages', () => {
  it('disputes have 48 hours, flagged messages 24 from the oldest one', async () => {
    expect([DISPUTE_HOURS, FLAGGED_HOURS]).toEqual([48, 24]);
    const { tabs } = await getWork(admin, now);
    for (const [kind, hours] of [
      ['dispute', 48],
      ['flagged', 24],
    ] as const) {
      const item = tabs.todo.find((i) => i.kind === kind)!;
      const passed = Math.floor((now.getTime() - Date.parse(item.since)) / 60_000);
      expect(Math.abs(item.left!.minutes - (hours * 60 - passed)), kind).toBeLessThanOrEqual(1);
    }
    const [first] = await getFlagged(admin, now);
    expect(first.left).toBeDefined();
  });

  it('Late holds what is past its deadline, whoever has it', async () => {
    const soon = await getWork(admin, now);
    expect(soon.tabs.late.every((i) => i.left!.minutes <= 0)).toBe(true);
    const month = await getWork(admin, new Date(now.getTime() + 30 * DAY));
    expect(month.tabs.late.map((i) => i.kind)).toEqual(
      expect.arrayContaining(['dispute', 'flagged']),
    );
    const all = [...month.tabs.todo, ...month.tabs.others];
    const dated = new Set(all.filter((i) => i.left).map((i) => `${i.kind}:${i.id}`));
    expect(month.tabs.late).toHaveLength(dated.size);
  });

  it('an urgent report is never under late ordinary work, and no group is split', async () => {
    for (const days of [0, 2, 30]) {
      const { tabs } = await getWork(admin, new Date(now.getTime() + days * DAY));
      const order = tabs.todo.map((item) => WORK_GROUPS.indexOf(groupOf(item)));
      expect(order, `${days} days on`).toEqual([...order].sort((a, b) => a - b));
      expect(groupOf(tabs.todo[0])).toBe('urgent');
    }
  });
});

describe('this week and last week', () => {
  it('counts a moment in one week only', () => {
    const [from, to] = [new Date(now.getTime() - 7 * DAY), now];
    expect(inside(to.toISOString(), from, to)).toBe(true);
    expect(inside(from.toISOString(), from, to)).toBe(false);
    expect(inside(from.toISOString(), new Date(from.getTime() - 7 * DAY), from)).toBe(true);
  });

  it("last week's numbers are this week's, seven days ago", async () => {
    const { thisWeek, lastWeek } = await getPlatformNumbers(now);
    const before = await getPlatformNumbers(new Date(now.getTime() - 7 * DAY));
    expect(before.thisWeek).toEqual(lastWeek);
    const sent = (await reportStore().all()).filter(
      (r) => now.getTime() - Date.parse(r.createdAt) < 7 * DAY && Date.parse(r.createdAt) <= +now,
    );
    expect(thisWeek.reports).toBe(sent.length);
  });
});

describe('who is on duty', () => {
  it('names who is on duty until when, and who comes next', async () => {
    const at = new Date('2031-05-05T10:00:00.000Z');
    const iso = (hours: number) => new Date(at.getTime() + hours * HOUR).toISOString();
    expect(await getDutyBoard(at)).toEqual({ onDuty: [], next: null });
    await adminStore().addShifts('staff-moderator', [
      {
        id: 'duty-now',
        staffId: 'staff-moderator',
        start: iso(-1),
        end: iso(3),
        addedBy: 'staff-admin',
      },
    ]);
    await adminStore().addShifts('staff-mariam', [
      {
        id: 'duty-next',
        staffId: 'staff-mariam',
        start: iso(3),
        end: iso(9),
        addedBy: 'staff-admin',
      },
    ]);
    expect(await getDutyBoard(at)).toEqual({
      onDuty: [{ id: 'staff-moderator', name: 'Elif S.', role: 'moderator', until: iso(3) }],
      next: { name: 'Mariam A.', at: iso(3) },
    });
  });
});
