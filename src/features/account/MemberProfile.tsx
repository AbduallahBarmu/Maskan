import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { SiteShell } from '@/components/SiteShell';
import { listingCopy, priceParts } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { today } from '@/server/clock';
import { getViewer } from '@/server/services/session';
import { getHostReplies } from '@/server/services/host-stats';
import { countHostCancellations } from '@/server/services/hosting';
import { getListings } from '@/server/services/listings';
import { getPublicProfile } from '@/server/services/members';
import type { IconName } from '@/components/Icon';
import { Facts } from './Facts';
import { Suspense } from 'react';
import { ReviewsSection } from '@/features/reviews/ReviewsSection';

const memberSinceFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** A member's profile as other verified women see it. Hosts also show their rooms. */
export async function MemberProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getPublicProfile(id, await today());
  if (!profile) notFound();
  const own = (await getViewer())?.id === profile.id;

  const t = await getTranslations('profile');
  const tc = await getTranslations('common');
  const root = await getTranslations();
  const isHost = profile.roles.includes('host');
  const rooms = isHost
    ? (await getListings()).filter((listing) => listing.host.memberId === profile.id)
    : [];
  const languages = profile.languages.join(', ');
  const area = rooms[0]?.neighbourhood ?? profile.city;
  const hostCancellations = isHost ? await countHostCancellations(profile.id, await today()) : 0;
  const tierFact = profile.tier === 'trusted' ? t('facts.trusted') : t('facts.tier2');
  const replies = isHost ? (await getHostReplies())(profile.id) : null;

  const facts: Array<{ icon: IconName; text: string }> = isHost
    ? [
        { icon: 'shield' as const, text: tierFact },
        ...(profile.hostingNote ? [{ icon: 'home' as const, text: profile.hostingNote }] : []),
        ...(replies?.rate != null
          ? [{ icon: 'chat' as const, text: root('common.responseRate', { rate: replies.rate }) }]
          : []),
        ...(replies?.speed
          ? [{ icon: 'clock' as const, text: root(`common.replySpeed.${replies.speed}`) }]
          : []),
        { icon: 'heart' as const, text: t('facts.staysHosted', { count: replies?.hosted ?? 0 }) },
        ...(hostCancellations > 0
          ? [
              {
                icon: 'calendar' as const,
                text: t('facts.hostCancellations', { count: hostCancellations }),
              },
            ]
          : []),
        {
          icon: 'user' as const,
          text: t('facts.age', { range: tc(`ageRange.${profile.ageRange}`) }),
        },
      ]
    : [
        { icon: 'shield' as const, text: tierFact },
        {
          icon: 'calendar' as const,
          text: t('facts.memberSince', {
            date: memberSinceFormat.format(new Date(profile.memberSince)),
          }),
        },
        {
          icon: 'heart' as const,
          text: t('facts.completedStays', { count: profile.completedStays }),
        },
        ...(profile.prayerFoodNeeds
          ? [{ icon: 'moon' as const, text: profile.prayerFoodNeeds }]
          : []),
        ...(profile.homeCity
          ? [{ icon: 'pin' as const, text: t('facts.from', { city: profile.homeCity }) }]
          : []),
      ];

  return (
    <SiteShell>
      <main className="wrap main tight">
        <div className="narrow col">
          <section className="card">
            <div className="row">
              <Avatar
                name={profile.firstName}
                photo={profile.photo}
                size="lg"
                verified={profile.tier !== 'pending'}
              />
              <div className="col-s">
                <h1 className="h2">{profile.firstName}</h1>
                <p className="meta">
                  {isHost
                    ? t('hostMeta', { area, languages })
                    : t('meta', { age: tc(`ageRange.${profile.ageRange}`), languages })}
                </p>
              </div>
            </div>
            {profile.bio && <p>{profile.bio}</p>}
          </section>

          <section className="card">
            <h2 className="h4">{t('about')}</h2>
            <Facts items={facts} />
          </section>

          {rooms.length > 0 && (
            <section className="card">
              <h2 className="h4">{t('herRooms', { count: rooms.length })}</h2>
              {rooms.map((room) => {
                const price = priceParts(room.price, root);
                return (
                  <div key={room.id} className="li">
                    <div className="col-s">
                      <span className="strong">{listingCopy(room, 'en', root).title}</span>
                      <span className="meta">
                        {t('roomMeta', {
                          price: price.amount,
                          unit: price.unit,
                          homeType: tc(`homeType.${room.homeType}`),
                        })}
                      </span>
                    </div>
                    <Link className="btn btn-line btn-sm" href={routes.listing(room.id)}>
                      {t('view')}
                    </Link>
                  </div>
                );
              })}
            </section>
          )}

          <Suspense fallback={<div className="skel" style={{ height: 120 }} />}>
            <ReviewsSection about={profile.id} />
          </Suspense>

          {!own && (
            <div className="row">
              <Link
                className="btn btn-line"
                href={routes.report({ kind: 'member', id: profile.id })}
              >
                {tc('report')}
              </Link>
              <Link
                className="btn btn-ghost"
                href={routes.report({ kind: 'member', id: profile.id })}
              >
                {tc('block')}
              </Link>
            </div>
          )}
        </div>
      </main>
    </SiteShell>
  );
}
