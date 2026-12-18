'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { decideIdAction, lookAtIdAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

const eye = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    aria-hidden="true"
  >
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/**
 * One picture, blurred until the staff member chooses to look. The look is logged first,
 * then the picture loads from Maskan's private storage, for staff who looked only.
 * `picture` says whether Maskan keeps it: deleted 30 days after the decision, or none.
 */
export function IdPicture({
  id,
  what,
  seen,
  picture,
}: {
  id: string;
  what: 'id' | 'selfie';
  seen: boolean;
  picture: 'kept' | 'removed' | 'none';
}) {
  const kept = picture === 'kept';
  const t = useTranslations('admin.idCheck');
  const [shown, setShown] = useState(seen);
  const [pending, start] = useTransition();
  return (
    <div className="idbox">
      {shown && kept ? (
        // Served by /api/id-checks only to staff who chose to look; never cached.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="idimg"
          src={`/api/id-checks/${id}/${what}`}
          alt={t(what === 'id' ? 'idPhoto' : 'selfie')}
        />
      ) : (
        <div className={what === 'id' ? 'idcard' : 'idcard blur'} />
      )}
      <div className="over" hidden={shown && kept}>
        {shown ? (
          <span role="status">
            {t(picture === 'kept' ? 'loading' : picture === 'removed' ? 'removed' : 'noPicture')}
          </span>
        ) : (
          <>
            {eye}
            {t(what === 'id' ? 'idPhoto' : 'selfie')}
            <button
              type="button"
              className="btn btn-line"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await lookAtIdAction(id, what);
                  if (r.ok) setShown(true);
                })
              }
            >
              {t(what === 'id' ? 'showId' : 'showSelfie')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function IdDecide({ id, name }: { id: string; name: string }) {
  const t = useTranslations('admin.idCheck');
  return (
    <ActionForm action={decideIdAction} hidden={{ id }} label={t('decide')}>
      <div className="fld">
        <label htmlFor="id-note">{t('note')}</label>
        <textarea id="id-note" name="note" maxLength={500} />
      </div>
      <input type="hidden" name="message" value={t('selfieMessage')} />
      <div className="col-s" style={{ gap: 10 }}>
        <button type="submit" name="kind" value="approve" className="btn btn-teal btn-full">
          {t('approve', { name })}
        </button>
        <button type="submit" name="kind" value="newSelfie" className="btn btn-line btn-full">
          {t('askSelfie')}
        </button>
        <Link className="btn btn-ghost btn-full" href={`/admin/verifications/${id}/reject`}>
          {t('reject')}
        </Link>
      </div>
    </ActionForm>
  );
}

const reasons = ['face', 'unreadable', 'expired', 'man', 'other'] as const;

export function IdReject({
  id,
  defaultReason,
}: {
  id: string;
  defaultReason: (typeof reasons)[number];
}) {
  const t = useTranslations('admin.idCheck');
  return (
    <ActionForm action={decideIdAction} hidden={{ id, kind: 'reject' }} label={t('reject')}>
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('rejectReason')}</legend>
        {reasons.map((r) => (
          <label key={r} className="chk">
            <input type="radio" name="reason" value={r} defaultChecked={r === defaultReason} />
            <span>{t(`reasons.${r}`)}</span>
          </label>
        ))}
      </fieldset>
      <div className="fld">
        <label htmlFor="reject-message">{t('messageToHer')}</label>
        <textarea
          id="reject-message"
          name="message"
          maxLength={1000}
          defaultValue={t('rejectMessage')}
        />
      </div>
      <p className="hint">{t('tryAgain')}</p>
      <div className="row">
        <button type="submit" className="btn btn-danger">
          {t('rejectSubmit')}
        </button>
        <Link className="btn btn-ghost" href={`/admin/verifications/${id}`}>
          {t('back')}
        </Link>
      </div>
    </ActionForm>
  );
}
