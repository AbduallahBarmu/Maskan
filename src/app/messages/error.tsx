'use client';

import { useTranslations } from 'next-intl';

export default function MessagesError({ retry }: { retry: () => void }) {
  const t = useTranslations('messages');
  return (
    <section className="mx-empty mx-error">
      <div role="alert">
        <h2>{t('errorTitle')}</h2>
        <p>{t('errorBody')}</p>
        <button type="button" className="btn btn-teal" onClick={() => retry()}>
          {t('tryAgain')}
        </button>
      </div>
    </section>
  );
}
