'use client';

import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore, useTransition } from 'react';
import { startShareAction, stopShareAction } from '@/server/actions/safety';
import type { TripShare } from '@/types/safety';

/** Start or stop sharing; while shared, the link to copy. */
export function TripShareControls({
  kind,
  subjectId,
  link,
}: {
  kind: TripShare['kind'];
  subjectId: string;
  /** The share path while shared, else null. */
  link: string | null;
}) {
  const t = useTranslations('safety.share');
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  // The site's address, known only in the browser; the server renders the path alone.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => '',
  );
  const full = link ? `${origin}${link}` : null;

  function run(action: () => Promise<{ ok: boolean }>) {
    setFailed(false);
    start(async () => {
      try {
        const result = await action();
        if (!result.ok) setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="col-s">
      {link && (
        <div className="fld">
          <label htmlFor={`share-link-${subjectId}`}>{t('link')}</label>
          <input id={`share-link-${subjectId}`} readOnly value={full ?? ''} />
        </div>
      )}
      {failed && (
        <div className="err" role="alert">
          {t('failed')}
        </div>
      )}
      <div className="row">
        {link ? (
          <>
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => {
                void navigator.clipboard?.writeText(full ?? link).then(() => setCopied(true));
              }}
            >
              {copied ? t('copied') : t('copy')}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={pending}
              onClick={() => run(() => stopShareAction(kind, subjectId))}
            >
              {t('stop')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-teal"
            disabled={pending}
            onClick={() => run(() => startShareAction(kind, subjectId))}
          >
            {t('start')}
          </button>
        )}
      </div>
    </div>
  );
}
