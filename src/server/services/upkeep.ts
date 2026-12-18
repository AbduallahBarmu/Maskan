import 'server-only';
import { liftEndedHolds } from './admin/accounts';
import { removeOldIdPictures } from './verification';

/**
 * Housekeeping the upkeep job runs every 15 minutes: holds whose end date has passed are
 * lifted, and ID pictures are deleted 30 days after their check was decided (D-38). Each
 * step is safe to run again.
 */
export async function runUpkeep(now: Date = new Date()) {
  const liftedHolds = await liftEndedHolds(now);
  const removedIdPictures = await removeOldIdPictures(now);
  return { liftedHolds, removedIdPictures };
}
