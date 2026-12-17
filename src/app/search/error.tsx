'use client';

import { useTranslations } from 'next-intl';

export default function SearchError({ retry }: { retry: () => void }) {
  const t = useTranslations('search.error');
  const tc = useTranslations('common');
  return (
    <div className="wrap main tight">
      <div className="card narrow" role="alert">
        <h1 className="h3">{t('title')}</h1>
        <p className="meta">{t('body')}</p>
        <div>
          <button type="button" className="btn btn-teal" onClick={() => retry()}>
            {tc('tryAgain')}
          </button>
        </div>
      </div>
    </div>
  );
}
