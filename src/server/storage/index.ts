import 'server-only';
import { localStorage } from './local';
import { s3Storage } from './s3';

export type { FileStorage, UploadTarget } from './types';
export { UPLOAD_SECONDS } from './types';
import type { FileStorage } from './types';

let current: FileStorage | undefined;

/**
 * Chosen by STORAGE_DRIVER: "s3" (with S3_ENDPOINT, S3_REGION, S3_BUCKET,
 * S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) or "local" (LOCAL_STORAGE_DIR, default
 * ".storage"). A production server must say which, so it never writes to its own disk by
 * accident.
 */
export function fileStorage(): FileStorage {
  if (current) return current;
  const driver =
    process.env.STORAGE_DRIVER ?? (process.env.NODE_ENV === 'production' ? '' : 'local');
  if (driver === 's3') current = s3Storage();
  else if (driver === 'local') current = localStorage(process.env.LOCAL_STORAGE_DIR ?? '.storage');
  else throw new Error('Set STORAGE_DRIVER to "s3" or "local" (see .env.example).');
  return current;
}

/** Tests choose their own storage. */
export function setFileStorage(storage: FileStorage | undefined): void {
  current = storage;
}
