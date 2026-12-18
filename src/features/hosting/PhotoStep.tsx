'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  photoProblem,
  type PhotoProblem,
} from '@/lib/photo-rules';
import {
  deletePhotoAction,
  finishPhotoUploadAction,
  startPhotoUploadAction,
} from '@/server/actions/photos';

type UploadError = PhotoProblem | 'notImage' | 'failed' | 'notAllowed' | 'missing';

interface Upload {
  key: string;
  name: string;
  /** 0 to 100 while sending; null once it is being checked on the server. */
  percent: number | null;
  error?: UploadError;
}

export interface PhotoStepProps {
  listingId: string;
  /** Her photos in order: stored photo ids, or the names of sample photos. */
  photos: string[];
  /** Which of `photos` are stored photos (the rest are names from the sample data). */
  stored: string[];
  min: number;
  /** Too few photos when she tried to continue. */
  invalid: boolean;
  onChange: (photos: string[]) => void;
}

/** Sends one file to its upload address, reporting progress. */
function send(
  target: { url: string; headers: Record<string, string> },
  file: File,
  onProgress: (percent: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', target.url);
    for (const [name, value] of Object.entries(target.headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

/**
 * Step 2: upload, order and remove photos. Each file goes straight to private storage,
 * then the server checks it, strips its metadata and makes the sizes. The first photo is
 * the cover on cards and the listing page.
 */
export function PhotoStep({ listingId, photos, stored, min, invalid, onChange }: PhotoStepProps) {
  const t = useTranslations('hosting.editor.step2');
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [storedIds, setStoredIds] = useState(() => new Set(stored));
  // The latest order, for uploads that finish after she has moved things.
  const current = useRef(photos);
  useEffect(() => {
    current.current = photos;
  }, [photos]);

  const patch = (key: string, change: Partial<Upload>) =>
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));

  async function upload(files: File[]) {
    const queued = files.map((file) => ({ key: crypto.randomUUID(), file }));
    setUploads((list) => [
      ...list,
      ...queued.map(({ key, file }) => ({ key, name: file.name, percent: 0 })),
    ]);
    // One at a time, in the order she picked them, so the count is always right.
    for (const { key, file } of queued) {
      const problem = photoProblem(file, current.current.length);
      if (problem) {
        patch(key, { error: problem, percent: null });
        continue;
      }
      try {
        const start = await startPhotoUploadAction(listingId, { type: file.type, size: file.size });
        if (!start.ok) {
          patch(key, { error: start.reason, percent: null });
          continue;
        }
        const sent = await send(start.target, file, (percent) => patch(key, { percent }));
        if (!sent) {
          patch(key, { error: 'failed', percent: null });
          continue;
        }
        patch(key, { percent: null });
        const done = await finishPhotoUploadAction(listingId, start.uploadId);
        if (!done.ok) {
          patch(key, { error: done.reason, percent: null });
          continue;
        }
        setStoredIds((ids) => new Set(ids).add(done.photoId));
        current.current = [...current.current, done.photoId];
        onChange(current.current);
        setUploads((list) => list.filter((u) => u.key !== key));
      } catch {
        patch(key, { error: 'failed', percent: null });
      }
    }
  }

  function move(from: number, to: number) {
    const next = [...photos];
    const [photo] = next.splice(from, 1);
    next.splice(to, 0, photo);
    onChange(next);
  }

  async function remove(index: number) {
    const photo = photos[index];
    onChange(photos.filter((_, i) => i !== index));
    if (storedIds.has(photo)) await deletePhotoAction(listingId, photo).catch(() => undefined);
  }

  const missing = Math.max(0, min - photos.length);
  const full = photos.length >= MAX_LISTING_PHOTOS;

  return (
    <section className="card">
      <p>{t('body', { min })}</p>
      <ul className="pgrid" aria-label={t('listLabel')}>
        {photos.map((photo, i) => (
          <li key={photo} className="ptile">
            <div className="photo ratio">
              {storedIds.has(photo) ? (
                // Already sized on the server; next/image would only resize it again.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/photos/${photo}/thumb`} alt={t('photo', { n: i + 1 })} />
              ) : (
                <span className="pname">{photo}</span>
              )}
              {i === 0 && <span className="tag tag-teal pcover">{t('cover')}</span>}
            </div>
            <div className="row ptools">
              {i > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-line"
                  aria-label={t('moveEarlier', { n: i + 1 })}
                  onClick={() => move(i, i - 1)}
                >
                  <span className="pflip" aria-hidden="true">
                    ‹
                  </span>
                </button>
              )}
              {i < photos.length - 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-line"
                  aria-label={t('moveLater', { n: i + 1 })}
                  onClick={() => move(i, i + 1)}
                >
                  <span className="pflip" aria-hidden="true">
                    ›
                  </span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-line"
                aria-label={t('remove', { n: i + 1 })}
                onClick={() => remove(i)}
              >
                <span aria-hidden="true">×</span>
              </button>
              {i > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-line"
                  aria-label={t('makeCoverLabel', { n: i + 1 })}
                  onClick={() => move(i, 0)}
                >
                  {t('makeCover')}
                </button>
              )}
            </div>
          </li>
        ))}
        {uploads.map((u) => (
          <li key={u.key} className="ptile">
            <div className={u.error ? 'photo ratio perr' : 'photo ratio'}>
              <span className="pname">{u.name}</span>
            </div>
            {u.error ? (
              <div className="col-s" style={{ gap: 4 }}>
                <span className="err" role="alert">
                  {t(`errors.${u.error}`, {
                    max: MAX_PHOTO_BYTES / 1024 / 1024,
                    most: MAX_LISTING_PHOTOS,
                  })}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}
                >
                  {t('dismiss')}
                </button>
              </div>
            ) : (
              <div className="col-s" style={{ gap: 4 }}>
                <progress
                  max={100}
                  value={u.percent ?? undefined}
                  aria-label={t('uploading', { name: u.name })}
                />
                <span className="small">
                  {u.percent === null ? t('checking') : t('percent', { percent: u.percent })}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {missing > 0 && (
        <p className={invalid ? 'err' : 'hint'} role={invalid ? 'alert' : undefined}>
          {t('missing', { count: photos.length, min, left: missing })}
        </p>
      )}
      <p className="hint">
        {t('limits', { max: MAX_PHOTO_BYTES / 1024 / 1024, most: MAX_LISTING_PHOTOS })}
      </p>
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void upload(files);
        }}
      />
      <div>
        <button
          type="button"
          className="btn btn-line"
          disabled={full}
          onClick={() => input.current?.click()}
        >
          {t('add')}
        </button>
      </div>
    </section>
  );
}
