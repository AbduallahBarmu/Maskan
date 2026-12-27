'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/Checkbox';
import { decideListingAction, deleteListingAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

const checks = ['photos', 'womenOnly', 'hostVerified', 'address', 'rules', 'price'] as const;

/** "What we check": every box ticked before Approve; or ask for changes, or reject. */
export function ListingDecide({
  id,
  host,
  womenOnlyFull,
}: {
  id: string;
  host: string;
  womenOnlyFull: boolean;
}) {
  const t = useTranslations('admin.listing');
  return (
    <ActionForm action={decideListingAction} hidden={{ id }} label={t('decide')}>
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('whatWeCheck')}</legend>
        {checks.map((c) => (
          <label key={c} className="chk">
            <Checkbox name="checks" value={c} />
            <span>
              {t(`checks.${c === 'womenOnly' && !womenOnlyFull ? 'womenOnlyScheduled' : c}`)}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="col-s" style={{ gap: 10 }}>
        <button type="submit" name="kind" value="approve" className="btn btn-teal btn-full">
          {t('approve')}
        </button>
        <Link className="btn btn-line btn-full" href={`/admin/listings/${id}/changes`}>
          {t('askChanges')}
        </Link>
      </div>
      <details>
        <summary className="link">{t('reject')}</summary>
        <div className="fld">
          <label htmlFor="reject-reason">{t('rejectReason', { name: host })}</label>
          <textarea id="reject-reason" name="reason" maxLength={500} />
        </div>
        <button type="submit" name="kind" value="reject" className="btn btn-danger">
          {t('rejectSubmit')}
        </button>
      </details>
    </ActionForm>
  );
}

/** Ask for changes: suggested fixes to tick, one of her own, and a message. */
export function ChangesForm({
  id,
  host,
  suggestions,
}: {
  id: string;
  host: string;
  suggestions: string[];
}) {
  const t = useTranslations('admin.listing');
  return (
    <ActionForm
      action={decideListingAction}
      hidden={{ id, kind: 'changes' }}
      label={t('askChanges')}
    >
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('fixes')}</legend>
        {suggestions.map((s) => (
          <label key={s} className="chk">
            <Checkbox name="fixes" value={s} defaultChecked />
            <span>{s}</span>
          </label>
        ))}
      </fieldset>
      <div className="fld">
        <label htmlFor="other-fix">{t('otherFix')}</label>
        <input id="other-fix" name="otherFix" maxLength={200} />
      </div>
      <div className="fld">
        <label htmlFor="changes-message">{t('message')}</label>
        <textarea
          id="changes-message"
          name="message"
          maxLength={1000}
          defaultValue={t('messageDefault')}
        />
      </div>
      <div className="row">
        <button type="submit" className="btn btn-teal">
          {t('sendTo', { name: host })}
        </button>
        <Link className="btn btn-ghost" href={`/admin/listings/${id}`}>
          {t('back')}
        </Link>
      </div>
      <p className="hint">{t('clockStops')}</p>
    </ActionForm>
  );
}

/** Deletes a listing in any state, with the reason its host reads. */
export function DeleteListingForm({ id, host }: { id: string; host: string }) {
  const t = useTranslations('admin.listing.delete');
  return (
    <ActionForm action={deleteListingAction} hidden={{ id }} label={t('submit')}>
      <div className="fld">
        <label htmlFor="delete-reason">{t('reason', { name: host })}</label>
        <textarea
          id="delete-reason"
          name="reason"
          maxLength={500}
          required
          aria-describedby="delete-reason-hint"
        />
        <p className="hint" id="delete-reason-hint">
          {t('reasonHint')}
        </p>
      </div>
      <div className="row">
        <button type="submit" className="btn btn-danger">
          {t('submit')}
        </button>
        <Link className="btn btn-ghost" href={`/admin/listings/${id}`}>
          {t('keep')}
        </Link>
      </div>
    </ActionForm>
  );
}
