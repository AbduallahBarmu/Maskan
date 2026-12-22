'use client';

import { useTranslations } from 'next-intl';
import { appealAction } from '@/server/actions/admin';
import type { AppealAbout } from '@/types/report';
import { ActionForm } from './ActionForm';

/** Uphold or keep the decision; a ban can also become a warning. */
export function AppealForm({ appealId, about }: { appealId: string; about: AppealAbout }) {
  const t = useTranslations('admin.appeals');
  const uphold = {
    banned: 'reverse',
    onHold: 'lift',
    listing: 'approve',
    event: 'approve',
    plan: 'approve',
    review: 'putBack',
  } as const;
  const keep = {
    banned: 'keepBan',
    onHold: 'keepHold',
    listing: 'keepRejection',
    event: 'keepRejection',
    plan: 'keepRejection',
    review: 'keepRemoved',
  } as const;
  return (
    <ActionForm action={appealAction} hidden={{ appealId }} label={t('decide')}>
      <div className="row">
        <button type="submit" name="decision" value="lift" className="btn btn-teal btn-sm">
          {t(uphold[about])}
        </button>
        {about === 'banned' && (
          <button type="submit" name="decision" value="warning" className="btn btn-line btn-sm">
            {t('warning')}
          </button>
        )}
        <button type="submit" name="decision" value="keep" className="btn btn-ghost btn-sm">
          {t(keep[about])}
        </button>
      </div>
    </ActionForm>
  );
}
