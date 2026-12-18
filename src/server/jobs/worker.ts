import 'server-only';
import { expireRequest, remindArrival, sweepStays } from '../services/stay-jobs';
import { runUpkeep } from '../services/upkeep';
import { getBoss } from './boss';
import { QUEUES, SWEEP_CRON, UPKEEP_CRON, type StayJobData } from './queues';

/**
 * Runs the timed jobs in this server process (started from src/instrumentation.ts).
 * Several servers can run it at once: pg-boss hands each job to one of them.
 */
export async function startJobWorker(): Promise<void> {
  const boss = await getBoss();
  await boss.work<StayJobData>(QUEUES.requestClock, async ([job]) => {
    await expireRequest(job.data.stayId);
  });
  await boss.work<StayJobData>(QUEUES.arrivalReminder, async ([job]) => {
    await remindArrival(job.data.stayId);
  });
  await boss.work(QUEUES.sweep, async () => {
    const done = await sweepStays();
    if (done.expired + done.reminded > 0) console.info('[jobs] sweep caught up', done);
  });
  await boss.schedule(QUEUES.sweep, SWEEP_CRON);
  await boss.work(QUEUES.upkeep, async () => {
    const done = await runUpkeep();
    if (done.liftedHolds + done.removedIdPictures > 0) console.info('[jobs] upkeep', done);
  });
  await boss.schedule(QUEUES.upkeep, UPKEEP_CRON);
}
