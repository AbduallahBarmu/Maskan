'use client';

import { useTranslations } from 'next-intl';
import { appealAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

export function AppealForm({ memberId, about }: { memberId: string; about: 'banned' | 'onHold' }) {
  const t = useTranslations('admin.appeals');
  return (
    <ActionForm action={appealAction} hidden={{ memberId }} label={t('decide')}>
      <div className="row">
        <button type="submit" name="decision" value="lift" className="btn btn-teal btn-sm">
          {t(about === 'banned' ? 'reverse' : 'lift')}
        </button>
        <button type="submit" name="decision" value="warning" className="btn btn-line btn-sm">
          {t('warning')}
        </button>
        <button type="submit" name="decision" value="keep" className="btn btn-ghost btn-sm">
          {t(about === 'banned' ? 'keepBan' : 'keepHold')}
        </button>
      </div>
    </ActionForm>
  );
}
