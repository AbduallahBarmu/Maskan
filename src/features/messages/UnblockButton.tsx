'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { unblockAction } from '@/server/actions/messages';

export function UnblockButton({ threadId }: { threadId: string }) {
  const t = useTranslations('messages');
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-line btn-sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await unblockAction(threadId);
        })
      }
    >
      {t('unblock')}
    </button>
  );
}
