'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { MockHint } from '@/components/MockHint';
import { mockModerateAction } from '@/server/actions/hosting';

/** Testing only: decides the review, since there is no moderator yet (Phase 9). */
export function ModerateButtons({ id }: { id: string }) {
  const t = useTranslations('hosting.state');
  const tc = useTranslations('common');
  const [pending, start] = useTransition();
  const decide = (outcome: 'approve' | 'changes' | 'reject') =>
    start(async () => {
      await mockModerateAction(id, outcome);
    });
  return (
    <div className="col-s">
      <MockHint>{tc('mockHint', { hint: t('mockModerate') })}</MockHint>
      <div className="row">
        <button
          type="button"
          className="btn btn-line btn-sm"
          disabled={pending}
          onClick={() => decide('approve')}
        >
          {t('approve')}
        </button>
        <button
          type="button"
          className="btn btn-line btn-sm"
          disabled={pending}
          onClick={() => decide('changes')}
        >
          {t('askChanges')}
        </button>
        <button
          type="button"
          className="btn btn-line btn-sm"
          disabled={pending}
          onClick={() => decide('reject')}
        >
          {t('reject')}
        </button>
      </div>
    </div>
  );
}
