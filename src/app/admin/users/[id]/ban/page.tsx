import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { BanDenied, BanForm } from '@/features/admin/AccountForms';
import { AdminHead } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { findMember } from '@/server/services/admin/accounts';
import { getStaffViewer } from '@/server/services/admin/core';
import { findReport } from '@/server/services/admin/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.ban');
  return { title: t('metadata') };
}

/** Ban for good: supervisors only, with a reason and BAN typed to confirm. */
async function BanPageContent({ params, searchParams }: PageProps<'/admin/users/[id]/ban'>) {
  await connection();
  const { id } = await params;
  const { case: caseParam } = await searchParams;
  const member = await findMember(id);
  if (!member || member.deletedAt) notFound();
  const t = await getTranslations('admin.ban');
  const { staff } = await getStaffViewer();
  const report = typeof caseParam === 'string' ? await findReport(caseParam) : undefined;
  const back = report ? `/admin/reports/${report.id}` : `/admin/users/${id}`;
  const name = member.firstName;

  if (!staffCan(staff.role, 'ban')) {
    return (
      <>
        <AdminHead eyebrow={report?.reference} title={t('deniedTitle')} />
        <section className="card" style={{ maxWidth: 640 }}>
          <p>{t('deniedBody')}</p>
          <BanDenied memberId={id} caseId={report?.id} back={back} />
        </section>
      </>
    );
  }
  return (
    <>
      <AdminHead eyebrow={report?.reference} title={t('title', { name })} />
      <section className="card" style={{ maxWidth: 640 }}>
        {member.standing === 'banned' ? (
          <p className="note">
            <span>{t('already', { name })}</span>
          </p>
        ) : (
          <>
            <p>{t('body')}</p>
            <BanForm memberId={id} caseId={report?.id} back={back} />
          </>
        )}
      </section>
    </>
  );
}

export default function BanPage(props: PageProps<'/admin/users/[id]/ban'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <BanPageContent {...props} />
    </Suspense>
  );
}
