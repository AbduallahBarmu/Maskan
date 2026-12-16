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
      <div className="skel" style={{ height: 56, borderRadius: 16, maxWidth: 420 }} />
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel" style={{ height: 120, borderRadius: 20 }} />
        ))}
      </div>
      <div className="skel" style={{ height: 280, borderRadius: 20 }} />
    </div>
  );
}
