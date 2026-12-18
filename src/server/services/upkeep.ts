import 'server-only';
import { liftEndedHolds } from './admin/accounts';
import { remindEvents } from './event-jobs';
import { checkMissedArrivals } from './stay-jobs';
import { removeOldIdPictures } from './verification';

/**
 * Housekeeping the upkeep job runs every 15 minutes: holds whose end date has passed are
 * lifted, ID pictures are deleted 30 days after their check was decided (D-38), and the
 * day before an event everyone going is reminded in its chat, and a guest who has not said
 * she arrived by the next morning is asked. Each step is safe to run again.
 */
export async function runUpkeep(now: Date = new Date()) {
  const liftedHolds = await liftEndedHolds(now);
  const removedIdPictures = await removeOldIdPictures(now);
  const eventReminders = await remindEvents(now);
  const missedArrivals = await checkMissedArrivals(now);
  return { liftedHolds, removedIdPictures, eventReminders, missedArrivals };
}
