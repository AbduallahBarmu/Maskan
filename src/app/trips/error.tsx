'use client';

import { useTranslations } from 'next-intl';

/** "We could not load your stays", with a retry that keeps her on the page. */
export default function StaysError({ retry }: { retry: () => void }) {
  const t = useTranslations('stays');
  return (
    <div className="col-l">
      <div className="narrow card" role="alert">
        <h1 className="t">{t('errorTitle')}</h1>
        <p>{t('errorBody')}</p>
        <div>
          <button type="button" className="btn btn-teal" onClick={() => retry()}>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    </div>
  );
}
