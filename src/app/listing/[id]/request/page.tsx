import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SiteShell } from '@/components/SiteShell';
import { RequestForm } from '@/features/booking/RequestForm';
import { withStats } from '@/server/services/host-stats';
import { getListing, isRemoved } from '@/server/services/listings';
import { firstFreeDates, isoDay } from '@/lib/stay-rules';
import { getTakenNights } from '@/server/services/stays';
import { today } from '@/server/clock';
import { toPublicProfile } from '@/server/services/members';
import { getCurrentMember } from '@/server/services/session';
import { HeldNotice, TurnedOffNotice } from '@/features/safety/StandingBanner';
import { memberMay } from '@/server/services/member-permissions';
import { canAct } from '@/server/services/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('request') };
}

// No generateStaticParams: renders at request time, like the listing page.

async function Request({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const found = await getListing(id);
  if (!found || (await isRemoved(id))) notFound();
  const me = await getCurrentMember('traveler');
  if (!canAct(me)) return <HeldNotice />;
  if (!(await memberMay(me, 'requestStays'))) return <TurnedOffNotice />;
  await connection();
  const now = new Date();
  const [[listing], taken] = await Promise.all([withStats([found], now), getTakenNights(id, now)]);
  // Her own choice comes in the address; without one, the form starts on free nights.
  const free = firstFreeDates(found.availableFrom, taken, isoDay(now));
  const member = toPublicProfile(me, await today());
  return (
    <RequestForm
      listing={listing}
      member={member}
      defaultCheckIn={free.checkIn}
      defaultCheckOut={free.checkOut}
    />
  );
}

export default async function RequestPage({ params }: PageProps<'/listing/[id]/request'>) {
  const t = await getTranslations('request');
  return (
    <SiteShell activeTab="stays">
      <main className="wrap main tight">
        <Suspense
          fallback={
            <div className="card narrow" role="status">
              <h1 className="h3">{t('loading')}</h1>
              <div className="skel" />
              <div className="skel" style={{ width: '60%' }} />
            </div>
          }
        >
          <Request params={params} />
        </Suspense>
      </main>
    </SiteShell>
  );
}
