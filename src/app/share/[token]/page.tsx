import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Note } from '@/components/Note';
import { SiteShell } from '@/components/SiteShell';
import { formatDayMonth } from '@/lib/listings';
import { getSharedTrip } from '@/server/services/safety';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('safety.view');
  // A private link: never in search results.
  return { title: t('metadata'), robots: { index: false, follow: false } };
}

const time = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Istanbul',
});

/** What a trusted contact sees: no sign in, no address, closes the day after. */
async function SharedTrip({ params }: PageProps<'/share/[token]'>) {
  await connection();
  const { token } = await params;
  const trip = await getSharedTrip(token, new Date());
  const t = await getTranslations('safety.view');
  if (!trip || !trip.open) {
    return (
      <section className="card">
        <h1 className="t2">{trip ? t('closedTitle') : t('notFoundTitle')}</h1>
        <p>{trip ? t('closedBody') : t('notFoundBody')}</p>
      </section>
    );
  }
  const names = trip.with.join(', ');
  return (
    <>
      <h1 className="d2">
        {trip.kind === 'stay'
          ? t('titleStay', { name: trip.firstName, place: trip.place })
          : t('titlePlan', { name: trip.firstName, place: trip.place })}
      </h1>
      <section className="card">
        <p className="strong">
          {t('dates', { from: formatDayMonth(trip.startDate), to: formatDayMonth(trip.endDate) })}
        </p>
        {names && <p>{trip.kind === 'stay' ? t('host', { names }) : t('companions', { names })}</p>}
        {trip.kind === 'stay' && (
          <p role="status">
            {trip.arrivedAt
              ? t('arrived', { time: time.format(new Date(trip.arrivedAt)) })
              : t('notArrived')}
          </p>
        )}
      </section>
      <Note icon="lock">{t('privacy')}</Note>
      <Note icon="shield">{t('danger')}</Note>
    </>
  );
}

export default function SharedTripPage(props: PageProps<'/share/[token]'>) {
  return (
    <SiteShell>
      <main className="wrap main tight">
        <div className="narrow col">
          <Suspense fallback={<div className="skel" style={{ height: 200 }} />}>
            <SharedTrip {...props} />
          </Suspense>
        </div>
      </main>
    </SiteShell>
  );
}
