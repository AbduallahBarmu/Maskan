'use client';

import { useTranslations } from 'next-intl';

/** "Your bookings are safe": a failed load changes nothing. */
export default function HostingError({ retry }: { retry: () => void }) {
  const t = useTranslations('hosting.today');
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
