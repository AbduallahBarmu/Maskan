'use client';

import { useTranslations } from 'next-intl';
import { reviewAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** For a review people can see: remove it, or answer the reports about it. */
export function ReviewDecide({ id, reported }: { id: string; reported: boolean }) {
  const t = useTranslations('admin.reviews');
  return (
    <>
      {reported && (
        <ActionForm action={reviewAction} hidden={{ id }} label={t('decide')}>
          <button type="submit" name="decision" value="keep" className="btn btn-line btn-full">
            {t('keep')}
          </button>
        </ActionForm>
      )}
      <ActionForm action={reviewAction} hidden={{ id }} label={t('remove')}>
        <div className="fld">
          <label htmlFor="review-reason">{t('reason')}</label>
          <textarea id="review-reason" name="reason" maxLength={500} />
          <span className="hint">{t('reasonHint')}</span>
        </div>
        <button type="submit" name="decision" value="remove" className="btn btn-danger btn-full">
          {t('remove')}
        </button>
      </ActionForm>
    </>
  );
}

export function ReviewRestore({ id }: { id: string }) {
  const t = useTranslations('admin.reviews');
  return (
    <ActionForm action={reviewAction} hidden={{ id }} label={t('restore')}>
      <div className="fld">
        <label htmlFor="review-restore">{t('restoreReason')}</label>
        <textarea id="review-restore" name="reason" maxLength={500} />
      </div>
      <button type="submit" name="decision" value="restore" className="btn btn-teal btn-full">
        {t('restore')}
      </button>
    </ActionForm>
  );
}
