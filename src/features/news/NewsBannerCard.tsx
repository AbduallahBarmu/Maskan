'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { routes } from '@/lib/routes';
import { closeNewsAction } from '@/server/actions/notices';
import { newsRead } from './Bell';
import { NewsBannerView } from './NewsViews';

export function NewsBannerCard({ id, title, body }: { id: string; title: string; body: string }) {
  const t = useTranslations('account.news');
  const [pending, start] = useTransition();
  return (
    <NewsBannerView label={t('banner')} title={title} body={body}>
      <Link className="btn btn-line btn-sm" href={routes.accountNews}>
        {t('read')}
      </Link>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={pending}
        aria-label={t('closeLabel', { title })}
        onClick={() =>
          start(async () => {
            await closeNewsAction(id);
            newsRead();
          })
        }
      >
        {t('close')}
      </button>
    </NewsBannerView>
  );
}
