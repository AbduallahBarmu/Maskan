import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { HoldForm } from '@/features/admin/AccountForms';
import { AdminHead } from '@/features/admin/ui';
import { findMember } from '@/server/services/admin/accounts';
import { findReport } from '@/server/services/admin/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.hold');
  return { title: t('metadata') };
}

/** Put an account on hold, from a case or from her record. She can appeal. */
async function HoldPageContent({ params, searchParams }: PageProps<'/admin/users/[id]/hold'>) {
  await connection();
  const { id } = await params;
  const { case: caseParam } = await searchParams;
  const member = await findMember(id);
  if (!member || member.deletedAt) notFound();
  const t = await getTranslations('admin.hold');
  const report = typeof caseParam === 'string' ? await findReport(caseParam) : undefined;
  const back = report ? `/admin/reports/${report.id}` : `/admin/users/${id}`;
  return (
    <>
      <AdminHead eyebrow={report?.reference} title={t('title', { name: member.firstName })} />
      <section className="card" style={{ maxWidth: 640 }}>
        {member.standing === 'onHold' || member.standing === 'banned' ? (
          <p className="note">
            <span>
              {t(member.standing === 'banned' ? 'alreadyBanned' : 'already', {
                name: member.firstName,
              })}
            </span>
          </p>
        ) : (
          <HoldForm
            memberId={id}
            caseId={report?.id}
            back={back}
            defaultReason={
              report?.category === 'suspectedMan'
                ? 'suspectedMan'
                : report?.category === 'fraud'
                  ? 'fraud'
                  : 'report'
            }
          />
        )}
      </section>
    </>
  );
}

export default function HoldPage(props: PageProps<'/admin/users/[id]/hold'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <HoldPageContent {...props} />
    </Suspense>
  );
}
