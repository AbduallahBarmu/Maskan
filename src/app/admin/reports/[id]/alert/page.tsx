import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AlertForm } from '@/features/admin/AccountForms';
import { AdminHead } from '@/features/admin/ui';
import { getCase } from '@/server/services/admin/reports';
import { getTripShareCity } from '@/server/services/safety';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.alert');
  return { title: t('metadata') };
}

/** Alerting a reporter's trusted contacts: only when she may be in danger and cannot answer. */
async function AlertPageContent({ params }: PageProps<'/admin/reports/[id]/alert'>) {
  await connection();
  const { id } = await params;
  const view = await getCase(id, new Date());
  if (!view || view.reporterContacts === 0) notFound();
  const t = await getTranslations('admin.alert');
  const city = await getTripShareCity(view.report.reporterId);
  const name = view.reporterName;
  return (
    <>
      <AdminHead eyebrow={view.report.reference} title={t('title', { name })} />
      <section className="card" style={{ maxWidth: 640 }}>
        <p>
          {city
            ? t('body', { name, count: view.reporterContacts, city })
            : t('bodyNoCity', { name, count: view.reporterContacts })}
        </p>
        <p className="hint">{t('noAddress')}</p>
        <AlertForm id={id} name={name} back={`/admin/reports/${id}`} />
        <div className="note">
          <span>{t('when')}</span>
        </div>
      </section>
    </>
  );
}

export default function AlertPage(props: PageProps<'/admin/reports/[id]/alert'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AlertPageContent {...props} />
    </Suspense>
  );
}
