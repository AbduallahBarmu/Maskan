'use client';

import { useTranslations } from 'next-intl';

/** What a console page shows while its data loads. Static, so navigation is instant. */
export function AdminSkeleton() {
  const t = useTranslations('admin.shell');
  return (
    <div className="col" aria-busy="true">
      <p className="muted" role="status">
        {t('loading')}
      </p>
      <div className="skel" style={{ height: 56, borderRadius: 12, maxWidth: 420 }} />
      <div className="skel" style={{ height: 110, borderRadius: 12 }} />
      <div className="skel" style={{ height: 280, borderRadius: 12 }} />
    </div>
  );
}
