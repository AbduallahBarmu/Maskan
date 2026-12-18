import { describe, expect, it } from 'vitest';
import { addDays, isoDay } from '@/lib/stay-rules';
import {
  askToBeTold,
  getAlerts,
  hasAlert,
  markAlertSeen,
  stopAlert,
} from '@/server/services/alerts';
import { eventStore } from '@/server/store/events';
import type { MaskanEvent } from '@/types/event';

const now = new Date();
const layla = 'member-layla';

describe('"Tell me when one is added"', () => {
  it('remembers what was there, and counts only what is added later', async () => {
    expect((await askToBeTold(layla, 'event', 'ignored', now)).ok).toBe(true);
    expect(await hasAlert(layla, 'event', '')).toBe(true);
    expect((await getAlerts(layla, now))[0]).toMatchObject({ kind: 'event', city: '', added: 0 });

    const [first] = await eventStore().all();
    const added: MaskanEvent = {
      ...first,
      id: 'event-new-walk',
      title: 'New walk',
      date: addDays(isoDay(now), 9),
      state: 'live',
    };
    await eventStore().insert(added);
    expect((await getAlerts(layla, now))[0].added).toBe(1);

    // An event still under review is not counted.
    await eventStore().insert({ ...added, id: 'event-in-review', state: 'underReview' });
    expect((await getAlerts(layla, now))[0].added).toBe(1);

    await markAlertSeen(layla, 'event', '', now);
    expect((await getAlerts(layla, now))[0].added).toBe(0);

    // Asking twice keeps one.
    await askToBeTold(layla, 'event', '', now);
    expect(await getAlerts(layla, now)).toHaveLength(1);

    await stopAlert(layla, 'event', '');
    expect(await getAlerts(layla, now)).toHaveLength(0);
  });

  it('stays are asked for by city, and only cities Maskan has', async () => {
    expect(await askToBeTold(layla, 'stay', 'Atlantis', now)).toEqual({
      ok: false,
      reason: 'unknownCity',
    });
    expect((await askToBeTold(layla, 'stay', 'Cairo', now)).ok).toBe(true);
    expect(await hasAlert(layla, 'stay', 'Cairo')).toBe(true);
    expect(await hasAlert(layla, 'stay', 'London')).toBe(false);
    expect((await getAlerts(layla, now)).find((a) => a.city === 'Cairo')?.added).toBe(0);
  });
});
