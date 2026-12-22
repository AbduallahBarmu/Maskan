import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { BanForm } from '@/features/admin/AccountForms';
import { AskAdminForm } from '@/features/admin/RequestForms';
import { AdminHead } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { findMember, getStaffViewer } from '@/server/services/admin/core';
import { findReport } from '@/server/services/admin/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.ban');
  return { title: t('metadata') };
}

const REASONS = ['man', 'fraud', 'safety', 'repeated'];

/** Ban for good: admins only (a moderator asks for it here), with a reason and BAN typed to confirm. */
async function BanPageContent({ params, searchParams }: PageProps<'/admin/users/[id]/ban'>) {
  await connection();
  const { id } = await params;
  const { case: caseParam, reason } = await searchParams;
  const member = await findMember(id);
  if (!member) notFound();
  const t = await getTranslations('admin.ban');
  const { staff } = await getStaffViewer();
  const report = typeof caseParam === 'string' ? await findReport(caseParam) : undefined;
  const back = report ? `/admin/reports/${report.id}` : `/admin/users/${id}`;
  const name = member.firstName;

  if (!staffCan(staff.role, 'ban')) {
    return (
      <>
        <AdminHead eyebrow={report?.reference} title={t('deniedTitle', { name })} />
        <section className="card" style={{ maxWidth: 640 }}>
          <p>{t('deniedBody')}</p>
          {member.standing === 'banned' ? (
            <div className="note">
              <span>{t('already', { name })}</span>
            </div>
          ) : (
            <AskAdminForm kind="ban" memberId={id} caseId={report?.id} />
          )}
          <div className="row">
            {member.standing !== 'onHold' && member.standing !== 'banned' && (
              <Link
                className="btn btn-teal"
                href={`/admin/users/${id}/hold${report ? `?case=${report.id}` : ''}`}
              >
                {t('holdInstead')}
              </Link>
            )}
            <Link className="btn btn-ghost" href={back}>
              {t('back')}
            </Link>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <AdminHead eyebrow={report?.reference} title={t('title', { name })} />
      <section className="card" style={{ maxWidth: 640 }}>
        {member.standing === 'banned' ? (
          <div className="note">
            <span>{t('already', { name })}</span>
          </div>
        ) : (
          <>
            <p>{t('body')}</p>
            <BanForm
              memberId={id}
              caseId={report?.id}
              back={back}
              defaultReason={REASONS.find((r) => r === reason)}
            />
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
