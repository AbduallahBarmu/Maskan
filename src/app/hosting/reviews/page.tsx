import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { HostingHeader } from '@/features/hosting/HostingHeader';
import { getDashboard, getHostStays } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingReviews') };
}

const monthYear = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Her completed stays with review slots. Writing reviews arrives in Stage 1.7. */
async function HostReviews() {
  await connection();
  const now = new Date();
  const t = await getTranslations('hosting.reviews');
  const host = await getHostingMember();
  const { staysHosted } = await getDashboard(host.id, now);
  const completed = (await getHostStays(host.id, now)).filter((v) => v.status === 'completed');
  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      <section className="card">
        <p className="strong">{t('summary', { count: staysHosted })}</p>
        {completed.map(({ stay, guest }) => (
          <div key={stay.id} className="li">
            <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
              <Avatar name={guest.firstName} photo={guest.photo} verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="strong">{guest.firstName}</span>
                <span className="muted">
                  {t('stayed', { month: monthYear.format(new Date(`${stay.checkIn}T00:00:00Z`)) })}{' '}
                  {t('slot')}
                </span>
              </div>
            </div>
          </div>
        ))}
        <p className="hint">{t('stage')}</p>
      </section>
    </div>
  );
}

export default function HostReviewsPage() {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 240 }} />}>
      <HostReviews />
    </Suspense>
  );
}
