import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { HoldForm } from '@/features/admin/AccountForms';
import { AskAdminForm } from '@/features/admin/RequestForms';
import { AdminHead } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { findMember, getStaffViewer } from '@/server/services/admin/core';
import { findReport } from '@/server/services/admin/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.hold');
  return { title: t('metadata') };
}

const REASONS = ['report', 'suspectedMan', 'fraud', 'rules'] as const;

/**
 * Put an account on hold, from a case, her record or a moderator's request. She can appeal.
 * Already on hold: an admin can change the hold, a moderator asks for 30 days.
 */
async function HoldPageContent({ params, searchParams }: PageProps<'/admin/users/[id]/hold'>) {
  await connection();
  const { id } = await params;
  const { case: caseParam, reason, length } = await searchParams;
  const member = await findMember(id);
  if (!member) notFound();
  const t = await getTranslations('admin.hold');
  const { staff } = await getStaffViewer();
  const canLong = staffCan(staff.role, 'longHold');
  const report = typeof caseParam === 'string' ? await findReport(caseParam) : undefined;
  const back = report ? `/admin/reports/${report.id}` : `/admin/users/${id}`;
  return (
    <>
      <AdminHead eyebrow={report?.reference} title={t('title', { name: member.firstName })} />
      <section className="card" style={{ maxWidth: 640 }}>
        {member.standing === 'onHold' && (
          <div className="note">
            <span>{t(canLong ? 'replaces' : 'already', { name: member.firstName })}</span>
          </div>
        )}
        {member.standing === 'banned' ? (
          <div className="note">
            <span>{t('alreadyBanned', { name: member.firstName })}</span>
          </div>
        ) : member.standing === 'onHold' && !canLong ? (
          <AskAdminForm kind="longHold" memberId={id} caseId={report?.id} />
        ) : (
          <HoldForm
            canLong={canLong}
            defaultLength={length === 'days30' ? 'days30' : 'review'}
            memberId={id}
            caseId={report?.id}
            back={back}
            defaultReason={
              REASONS.find((r) => r === reason) ??
              (report?.category === 'suspectedMan'
                ? 'suspectedMan'
                : report?.category === 'fraud'
                  ? 'fraud'
                  : 'report')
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
