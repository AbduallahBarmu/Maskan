import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { IdDecide, IdPicture } from '@/features/admin/IdForms';
import { AdminHead, Sla } from '@/features/admin/ui';
import { getStaffNames, getStaffViewer } from '@/server/services/admin/core';
import { getIdCheck, hasLooked } from '@/server/services/admin/verifications';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.idCheck');
  return { title: t('metadata') };
}

const ok = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M5 12l5 5 9-10" />
  </svg>
);
const warn = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M12 8v5M12 16.5v.5" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

/** One ID check: blurred pictures, the automatic checks, and the decision. */
async function IdCheckPageContent({ params }: PageProps<'/admin/verifications/[id]'>) {
  await connection();
  const now = new Date();
  const { id } = await params;
  const view = await getIdCheck(id, now);
  if (!view) notFound();
  const t = await getTranslations('admin.idCheck');
  const { staff } = await getStaffViewer();
  const staffName = await getStaffNames();
  const { check, member } = view;
  const [seenId, seenSelfie] = await Promise.all([
    hasLooked(staff.id, check.id, 'id'),
    hasLooked(staff.id, check.id, 'selfie'),
  ]);
  const name = member.firstName;
  const result = (pass: boolean, text: string) => (
    <span className={pass ? 'ok-i' : 'mid-i'}>
      {pass ? ok : warn}
      {text}
    </span>
  );
  const submitted = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(check.submittedAt));

  return (
    <>
      <Link className="link" href="/admin/verifications">
        {t('back')}
      </Link>
      <AdminHead eyebrow={t('submitted', { when: submitted })} title={t('title', { name })}>
        {check.status === 'waiting' ? (
          <Sla left={view.left} />
        ) : (
          <span className="tag tag-grey">{t(`status.${check.status}`)}</span>
        )}
      </AdminHead>
      <div className="case">
        <div className="col">
          <section className="card" aria-labelledby="pics-title">
            <h2 className="t2" id="pics-title">
              {t('pictures')}
            </h2>
            <div className="ids">
              <IdPicture id={check.id} what="id" seen={seenId} />
              <IdPicture id={check.id} what="selfie" seen={seenSelfie} />
            </div>
            <div className="watch" role="note">
              <span>{t('blurred')}</span>
            </div>
          </section>
          <section className="card" aria-labelledby="auto-title">
            <h2 className="t2" id="auto-title">
              {t('automatic')}
            </h2>
            <ul className="checks">
              <li>
                <span>{t('faceMatch')}</span>
                {result(check.faceMatch >= 80, t('faceScore', { score: check.faceMatch }))}
              </li>
              <li>
                <span>{t('liveness')}</span>
                {result(check.liveness, t(check.liveness ? 'passed' : 'notPassed'))}
              </li>
              <li>
                <span>{t('documentReal')}</span>
                {result(check.documentReal, t(check.documentReal ? 'passed' : 'unreadable'))}
              </li>
              <li>
                <span>{t('notExpired')}</span>
                {result(true, t('until', { year: check.expires.slice(0, 4) }))}
              </li>
              <li>
                <span>{t('nameMatches')}</span>
                {result(check.nameMatches, t(check.nameMatches ? 'passed' : 'nameDiffers'))}
              </li>
              <li>
                <span>{t('age')}</span>
                {result(check.age >= 18, t('ageValue', { age: check.age }))}
              </li>
            </ul>
          </section>
        </div>
        <aside className="col">
          <section className="card" aria-labelledby="id-decide">
            <h2 className="t2" id="id-decide">
              {t('decide')}
            </h2>
            {check.status === 'waiting' ? (
              <IdDecide id={check.id} name={name} />
            ) : (
              <p>
                {t('decidedBy', {
                  status: t(`status.${check.status}`),
                  name: staffName(check.decidedBy),
                })}
              </p>
            )}
            {check.note && <p className="hint">{check.note}</p>}
          </section>
          <section className="card">
            <p className="hint">{t('deleted')}</p>
          </section>
        </aside>
      </div>
    </>
  );
}

export default function IdCheckPage(props: PageProps<'/admin/verifications/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <IdCheckPageContent {...props} />
    </Suspense>
  );
}
