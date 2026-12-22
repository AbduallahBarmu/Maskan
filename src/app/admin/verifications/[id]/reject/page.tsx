import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { requireStaff } from '@/server/services/admin/core';
import { IdReject } from '@/features/admin/IdForms';
import { AdminHead } from '@/features/admin/ui';
import { getIdCheck } from '@/server/services/admin/verifications';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.idCheck');
  return { title: t('rejectMetadata') };
}

async function RejectIdContent({ params }: PageProps<'/admin/verifications/[id]/reject'>) {
  await connection();
  await requireStaff('idChecks');
  const { id } = await params;
  const view = await getIdCheck(id, new Date());
  if (!view || view.check.status !== 'waiting') notFound();
  const t = await getTranslations('admin.idCheck');
  const reason = view.check.reason;
  return (
    <>
      <AdminHead title={t('rejectTitle', { name: view.member.firstName })} />
      <section className="card" style={{ maxWidth: 640 }}>
        <IdReject
          id={id}
          defaultReason={
            reason === 'faceMatch'
              ? 'face'
              : reason === 'expired'
                ? 'expired'
                : reason === 'unreadable'
                  ? 'unreadable'
                  : 'other'
          }
        />
      </section>
    </>
  );
}

export default function RejectId(props: PageProps<'/admin/verifications/[id]/reject'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <RejectIdContent {...props} />
    </Suspense>
  );
}
