'use client';

import { useTranslations } from 'next-intl';
import { ActionButton } from '@/components/ConfirmButton';
import { termsAgreedAction } from '@/server/actions/messages';

/** Marks how she pays as agreed; both sides do, so neither is surprised later. */
export function TermsAgreed({ threadId, stayId }: { threadId: string; stayId: string }) {
  const t = useTranslations('messages.terms');
  return (
    <ActionButton
      label={t('mark')}
      failedLabel={t('failed')}
      action={() => termsAgreedAction(threadId, stayId)}
    />
  );
}
