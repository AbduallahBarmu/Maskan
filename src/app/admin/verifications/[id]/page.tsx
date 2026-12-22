import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { IdDecide, IdPicture } from '@/features/admin/IdForms';
import { AdminHead, Sla } from '@/features/admin/ui';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';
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
  const { staff } = await requireStaff('idChecks');
  const staffName = await getStaffNames();
  const { check, member } = view;
  const [seenId, seenSelfie] = await Promise.all([
    hasLooked(staff.id, check.id, 'id', now),
    hasLooked(staff.id, check.id, 'selfie', now),
  ]);
  const name = member.firstName;
  // Vendor scores, when an ID service checked first (D-6); none while a person checks all.
  const scores =
    check.faceMatch !== undefined &&
    check.liveness !== undefined &&
    check.documentReal !== undefined &&
    check.expires !== undefined &&
    check.nameMatches !== undefined &&
    check.age !== undefined
      ? {
          faceMatch: check.faceMatch,
          liveness: check.liveness,
          documentReal: check.documentReal,
          expires: check.expires,
          nameMatches: check.nameMatches,
          age: check.age,
        }
      : null;
  // Her pictures are kept until 30 days after the decision. Checks a vendor made first
  // (the sample ones) have no picture at Maskan.
  const picture = check.reason !== 'person' ? 'none' : check.photosRemovedAt ? 'removed' : 'kept';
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
              <IdPicture id={check.id} what="id" seen={seenId} picture={picture} />
              <IdPicture id={check.id} what="selfie" seen={seenSelfie} picture={picture} />
            </div>
            <div className="watch" role="note">
              <span>{t('blurred')}</span>
            </div>
          </section>
          {check.appeal && (
            <section className="card" aria-labelledby="appeal-title">
              <h2 className="t2" id="appeal-title">
                {t('appealTitle')}
              </h2>
              <p>{check.appeal}</p>
              <p className="hint">{t('appealFirst', { name: staffName(check.firstDecidedBy) })}</p>
            </section>
          )}
          {scores ? (
            <section className="card" aria-labelledby="auto-title">
              <h2 className="t2" id="auto-title">
                {t('automatic')}
              </h2>
              <ul className="checks">
                <li>
                  <span>{t('faceMatch')}</span>
                  {result(scores.faceMatch >= 80, t('faceScore', { score: scores.faceMatch }))}
                </li>
                <li>
                  <span>{t('liveness')}</span>
                  {result(scores.liveness, t(scores.liveness ? 'passed' : 'notPassed'))}
                </li>
                <li>
                  <span>{t('documentReal')}</span>
                  {result(scores.documentReal, t(scores.documentReal ? 'passed' : 'unreadable'))}
                </li>
                <li>
                  <span>{t('notExpired')}</span>
                  {result(true, t('until', { year: scores.expires.slice(0, 4) }))}
                </li>
                <li>
                  <span>{t('nameMatches')}</span>
                  {result(scores.nameMatches, t(scores.nameMatches ? 'passed' : 'nameDiffers'))}
                </li>
                <li>
                  <span>{t('age')}</span>
                  {result(scores.age >= 18, t('ageValue', { age: scores.age }))}
                </li>
              </ul>
            </section>
          ) : (
            <section className="card" aria-labelledby="hand-title">
              <h2 className="t2" id="hand-title">
                {t('byHand.title')}
              </h2>
              <p>{t('byHand.body')}</p>
              <ul className="checks">
                {(['face', 'real', 'expiry', 'name', 'age'] as const).map((key) => (
                  <li key={key}>
                    <span>{t(`byHand.items.${key}`, { name: member.firstName })}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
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
            <p className="hint">{t(check.reason === 'person' ? 'deletedByHand' : 'deleted')}</p>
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
