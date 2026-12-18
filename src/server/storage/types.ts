/** Where the browser sends one file, and the headers it must send with it. */
export interface UploadTarget {
  url: string;
  headers: Record<string, string>;
}

/**
 * Private file storage for photos (decision D-7). S3-compatible storage in the EU in
 * production; a folder on this machine in development and tests. Nothing in it is public:
 * the app serves each file after checking who may see it.
 */
export interface FileStorage {
  /** A short-lived address the browser can PUT exactly this file to. */
  uploadTarget(key: string, type: string, size: number): Promise<UploadTarget>;
  /** The file, or null if there is none or it is larger than `maxBytes`. */
  read(key: string, maxBytes: number): Promise<Buffer | null>;
  write(key: string, body: Buffer, type: string): Promise<void>;
  remove(keys: readonly string[]): Promise<void>;
}

/** Upload addresses last this long. */
export const UPLOAD_SECONDS = 10 * 60;
