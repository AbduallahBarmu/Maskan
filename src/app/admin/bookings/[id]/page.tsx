import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { ReadChatButton } from '@/features/admin/CaseForms';
import { DisputeForm } from '@/features/admin/DisputeForm';
import { AdminHead, Sla } from '@/features/admin/ui';
import { DISPUTE_HOURS, timeLeft } from '@/lib/admin-rules';
import { threadIdForStay } from '@/server/services/messages';
import { getBooking } from '@/server/services/admin/bookings';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.bookings');
  return { title: t('booking') };
}

/** One stay, and its dispute if there is one. */
async function BookingPageContent({ params }: PageProps<'/admin/bookings/[id]'>) {
  await connection();
  const { can } = await requireStaff('bookings');
  const { id } = await params;
  const row = await getBooking(id);
  const staffName = await getStaffNames();
  if (!row) notFound();
  const t = await getTranslations('admin');
  const { stay, listing, guestName, hostName, dispute } = row;
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(iso),
    );
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  return (
    <>
      <Link className="link" href="/admin/bookings">
        {t('bookings.back')}
      </Link>
      <AdminHead
        eyebrow={
          dispute
            ? t('dispute.opened', { name: guestName, when: when(dispute.openedAt) })
            : listing.city
        }
        title={dispute ? t('dispute.title', { ref: stay.reference }) : stay.reference}
      >
        <span className="tag tag-grey">{t(`bookings.status.${stay.status}`)}</span>
      </AdminHead>
      <div className="case">
        <div className="col">
          <section className="card" aria-labelledby="stay-title">
            <h2 className="t2" id="stay-title">
              {t('dispute.stay')}
            </h2>
            <dl className="dl">
              <dt>{t('bookings.col.guest')}</dt>
              <dd>{guestName}</dd>
              <dt>{t('bookings.col.host')}</dt>
              <dd>{hostName}</dd>
              <dt>{t('dispute.listing')}</dt>
              <dd>
                {listing.title} · {listing.city}
              </dd>
              <dt>{t('bookings.col.dates')}</dt>
              <dd>{t('bookings.dates', { from: day(stay.checkIn), to: day(stay.checkOut) })}</dd>
            </dl>
          </section>
          {dispute && (
            <section className="card" aria-labelledby="says-title">
              <h2 className="t2" id="says-title">
                {t('dispute.says')}
              </h2>
              <div className="col-s">
                <span className="lbl">{t('dispute.guestSays', { name: guestName })}</span>
                <blockquote className="note" style={{ margin: 0 }}>
                  <span>“{dispute.guestSays}”</span>
                </blockquote>
                <span className="lbl">{t('dispute.hostSays', { name: hostName })}</span>
                <blockquote className="note" style={{ margin: 0 }}>
                  <span>“{dispute.hostSays}”</span>
                </blockquote>
              </div>
              {can('readChat') && (
                <div className="row">
                  <ReadChatButton threadId={threadIdForStay(stay)} />
                </div>
              )}
            </section>
          )}
        </div>
        <aside className="col">
          {dispute && (
            <section className="card" aria-labelledby="outcome-title">
              <h2 className="t2" id="outcome-title">
                {t('dispute.decide')}
              </h2>
              {dispute.status === 'open' ? (
                <>
                  <p>
                    {t('work.col.left')}:{' '}
                    <Sla left={timeLeft(dispute.openedAt, DISPUTE_HOURS, new Date())} />
                  </p>
                  <DisputeForm id={dispute.id} />
                </>
              ) : (
                <p>
                  {t('dispute.decided', {
                    outcome: t(`dispute.outcomes.${dispute.outcome ?? 'noRuleBroken'}`),
                    name: staffName(dispute.decidedBy),
                  })}
                </p>
              )}
              <p className="hint">{t('dispute.money', { host: hostName, guest: guestName })}</p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

export default function BookingPage(props: PageProps<'/admin/bookings/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <BookingPageContent {...props} />
    </Suspense>
  );
}
