import 'server-only';
import { stayJobTimes } from '@/lib/stay-rules';
import type { Stay } from '@/types/stay';
import { stayTimeZone } from '../services/stay-jobs';
import type { StayStore } from '../store/stays';
import { getBoss } from './boss';
import { QUEUES, type StayJobData } from './queues';

/** Keeps a stay's timed jobs in step with the stay. */
export interface StayJobs {
  /** Schedules, moves or cancels its request clock and reminder after any change. */
  stayChanged(stay: Stay): Promise<void>;
}

/** No jobs: unit and database tests, and `JOBS=off`. */
export const noStayJobs: StayJobs = { stayChanged: async () => {} };

/**
 * pg-boss jobs keyed by the stay: one request clock and one reminder each at most. A new
 * time moves the waiting job; accepting, declining, withdrawing or cancelling removes it.
 */
export const pgBossStayJobs: StayJobs = {
  async stayChanged(stay) {
    const boss = await getBoss();
    const times = stayJobTimes(stay, await stayTimeZone(stay.listingId));
    const data: StayJobData = { stayId: stay.id };
    const plan: Array<[string, Date | null]> = [
      [QUEUES.requestClock, times.clock],
      [QUEUES.arrivalReminder, times.reminder],
    ];
    for (const [queue, at] of plan) {
      if (at) {
        await boss.upsert(queue, data, { singletonKey: stay.id, startAfter: at });
      } else {
        const waiting = await boss.findJobs(queue, { key: stay.id, queued: true });
        if (waiting.length > 0)
          await boss.cancel(
            queue,
            waiting.map((job) => job.id),
          );
      }
    }
  },
};

let current: StayJobs | undefined;

export function stayJobs(): StayJobs {
  current ??= process.env.JOBS === 'off' ? noStayJobs : pgBossStayJobs;
  return current;
}

/** Tests choose: none, a recorder, or pg-boss itself. */
export function setStayJobs(jobs: StayJobs | undefined): void {
  current = jobs;
}

/**
 * The stay store, telling the jobs about every new or changed stay, whichever service
 * changed it. A job that cannot be scheduled never fails the woman's action: it is
 * logged, and the sweep catches the stay up within minutes.
 */
export function withStayJobs(store: StayStore, jobs: () => StayJobs = stayJobs): StayStore {
  const changed = async (id: string) => {
    try {
      const stay = await store.get(id);
      if (stay) await jobs().stayChanged(stay);
    } catch (error) {
      console.error(`[jobs] could not schedule stay ${id}`, error);
    }
  };
  return {
    ...store,
    async insert(stay) {
      await store.insert(stay);
      await changed(stay.id);
    },
    async update(id, patch) {
      await store.update(id, patch);
      await changed(id);
    },
  };
}
