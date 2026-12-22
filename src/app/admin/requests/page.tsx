import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { RequestList } from '@/features/admin/RequestList';
import { AdminHead } from '@/features/admin/ui';
import { requireStaff } from '@/server/services/admin/core';
import { getRequests } from '@/server/services/admin/requests';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.requests');
  return { title: t('title') };
}

/** Admins only: the 30-day holds, bans and cases moderators asked about. */
async function RequestsContent() {
  await connection();
  await requireStaff('answerRequests');
  const t = await getTranslations('admin.requests');
  const requests = await getRequests();
  const waiting = requests.filter((q) => q.status === 'waiting');
  const answered = requests.filter((q) => q.status !== 'waiting');
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <section className="card" aria-labelledby="waiting-title">
        <h2 className="t2" id="waiting-title">
          {t('waiting')}
        </h2>
        {waiting.length === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <RequestList requests={waiting} canAnswer />
        )}
      </section>
      {answered.length > 0 && (
        <section className="card" aria-labelledby="answered-title">
          <h2 className="t2" id="answered-title">
            {t('answered')}
          </h2>
          <RequestList requests={answered} canAnswer />
        </section>
      )}
    </>
  );
}

export default function RequestsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <RequestsContent />
    </Suspense>
  );
}
