import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { FeatureList } from '@/components/FeatureList';
import { GoldDivider } from '@/components/GoldDivider';
import { Icon, type IconName } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { Covenant } from '@/features/landing/Covenant';
import { ListingCard } from '@/features/listings/ListingCard';
import { withStats } from '@/server/services/host-stats';
import { getSearchableListings } from '@/server/services/listings';
import { getViewer } from '@/server/services/session';
import { NoticesBanner } from '@/features/account/Notices';
import { NewsBanner } from '@/features/news/NewsBanner';
import { StandingBanner } from '@/features/safety/StandingBanner';
import { forVisitor } from '@/lib/listings';
import { routes } from '@/lib/routes';

const ways = [
  { id: 'stay', photo: '/images/room-university.jpg', href: routes.search },
  { id: 'travel', photo: '/images/istanbul.jpg', href: routes.plans },
  { id: 'belong', photo: '/images/belong-meal.jpg', href: routes.events },
] as const;

const trustSteps = ['check', 'choose', 'support', 'family'] as const;

const hostPerks = [
  { id: 'price', icon: 'coin' },
  { id: 'verified', icon: 'users' },
  { id: 'address', icon: 'lock' },
  { id: 'prayer', icon: 'moon' },
] as const satisfies ReadonlyArray<{ id: string; icon: IconName }>;

/** Listings read at request time: a host's ban or hold must hide her rooms at once. */
async function Listings() {
  await connection();
  const [found, viewer] = await Promise.all([getSearchableListings(), getViewer()]);
  const listings = await withStats(viewer ? found : found.map(forVisitor), new Date());
  return listings.map((listing) => <ListingCard key={listing.id} listing={listing} />);
}

function ListingsSkeleton() {
  return [0, 1, 2, 3].map((i) => (
    <div key={i} className="ph skel" style={{ minHeight: 280, borderRadius: 18 }} />
  ));
}

/** A member on hold sees it first, then what is unread from Maskan, then important news. */
async function MemberStanding() {
  const me = await getViewer();
  return me ? (
    <>
      <StandingBanner member={me} />
      <NoticesBanner memberId={me.id} />
      <NewsBanner member={me} />
    </>
  ) : null;
}

/** The invitation to join, for visitors only: members have joined already. */
async function VisitorsOnly({ children }: { children: ReactNode }) {
  return (await getViewer()) ? null : children;
}

/** The main page, for visitors and, once signed in, members' Home. */
export default async function LandingPage() {
  const t = await getTranslations('landing');
  const tc = await getTranslations('common');

  return (
    <SiteShell activeTab="home">
      <main className="wrap main">
        <Suspense fallback={null}>
          <MemberStanding />
        </Suspense>
        <section className="hero">
          <div className="col" style={{ gap: 28 }}>
            <span className="eyebrow">{t('eyebrow')}</span>
            <h1 className="h1">{t.rich('title', { em: (chunks) => <em>{chunks}</em> })}</h1>
            <p className="lead">{t('lead')}</p>
            <div className="trustline">
              <span>
                <Icon name="shield" size={20} />
                {t('trustline.id')}
              </span>
              <span>
                <Icon name="lock" size={20} />
                {t('trustline.address')}
              </span>
              <span>
                <Icon name="flag" size={20} />
                {t('trustline.reports')}
              </span>
            </div>
          </div>
          <div className="hero-art">
            <Photo
              className="arch"
              src="/images/hero-breakfast.jpg"
              alt={t('heroAlt')}
              sizes="(max-width: 959px) 100vw, 600px"
              eager
            />
            <div className="float" style={{ insetInlineStart: 0, bottom: 0 }}>
              <Avatar name="Maryam" photo="/images/host-maryam.jpg" verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="b">{t('heroHost')}</span>
                <span className="small">{t('heroHostMeta')}</span>
              </div>
            </div>
            <div className="float f2" style={{ insetInlineEnd: -16, top: 72 }}>
              <span className="tag tag-teal">
                <Icon name="shield" size={16} />
                {tc('homeType.women-only')}
              </span>
            </div>
          </div>
        </section>

        <GoldDivider />

        <section className="col" style={{ gap: 40 }}>
          <div className="col center" style={{ gap: 12 }}>
            <span className="eyebrow">{t('waysEyebrow')}</span>
            <h2 className="h2">{t('waysTitle')}</h2>
          </div>
          <div className="g3">
            {ways.map((way) => (
              <article key={way.id} className="way">
                <Photo
                  className="arch"
                  src={way.photo}
                  alt={t(`ways.${way.id}.title`)}
                  sizes="(max-width: 959px) 100vw, 400px"
                />
                <span className="eyebrow gold">{t(`ways.${way.id}.eyebrow`)}</span>
                <h3 className="h3">{t(`ways.${way.id}.title`)}</h3>
                <p className="meta">{t(`ways.${way.id}.body`)}</p>
                <Link className="link" href={way.href}>
                  {t(`ways.${way.id}.cta`)}
                  <Icon name="arrowRight" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="col" style={{ gap: 28 }}>
          <div className="between">
            <div className="col-s">
              <span className="eyebrow">{t('listingsEyebrow')}</span>
              <h2 className="h2">{t('listingsTitle')}</h2>
            </div>
            <Link className="btn btn-line" href={routes.search}>
              {t('seeAll')}
              <Icon name="arrowRight" />
            </Link>
          </div>
          <div className="g4">
            <Suspense fallback={<ListingsSkeleton />}>
              <Listings />
            </Suspense>
          </div>
        </section>

        <section className="panel dark" id="trust">
          <Pattern tone="gold" />
          <div className="col" style={{ gap: 40 }}>
            <div className="col" style={{ gap: 12, maxWidth: 640 }}>
              <span className="eyebrow">{t('trust.eyebrow')}</span>
              <h2 className="h2">{t('trust.title')}</h2>
              <p>{t('trust.body')}</p>
            </div>
            <div className="g4">
              {trustSteps.map((step, i) => (
                <div key={step} className="step">
                  <b>{i + 1}</b>
                  <h3>{t(`trust.steps.${step}.title`)}</h3>
                  <p>{t(`trust.steps.${step}.body`)}</p>
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: '16px 28px' }}>
              <VerifiedBadge label={tc('verified')} detail={t('trust.verifiedDetail')} />
              <VerifiedBadge
                tier="trusted"
                label={t('trust.trusted')}
                detail={t('trust.trustedDetail')}
              />
            </div>
            <div>
              <Link className="btn btn-gold" href={routes.trust}>
                {t('trust.more')}
              </Link>
            </div>
          </div>
        </section>

        <section className="g2" style={{ gap: 56, alignItems: 'center' }}>
          <Photo
            className="arch ratio-34"
            src="/images/host-portrait.jpg"
            alt={t('hosts.photoAlt')}
            sizes="(max-width: 639px) 100vw, 600px"
          />
          <div className="col" style={{ gap: 20 }}>
            <span className="eyebrow gold">{t('hosts.eyebrow')}</span>
            <h2 className="h2">{t('hosts.title')}</h2>
            <p className="lead">{t('hosts.lead')}</p>
            <FeatureList
              items={hostPerks.map((perk) => ({
                icon: perk.icon,
                label: t(`hosts.perks.${perk.id}`),
              }))}
              tone="gold"
            />
            <div className="row">
              <Link className="btn btn-gold" href={routes.hosting}>
                {t('hosts.create')}
              </Link>
              <Link className="btn btn-ghost" href={routes.guidelines}>
                {t('hosts.guidelines')}
              </Link>
            </div>
          </div>
        </section>

        <Suspense fallback={null}>
          <VisitorsOnly>
            <section className="panel ivory center" id="welcome">
              <Pattern fade />
              <div className="col center" style={{ gap: 16, maxWidth: 680, marginInline: 'auto' }}>
                <span className="eyebrow">{t('welcome.eyebrow')}</span>
                <h2 className="h2">{t('welcome.title')}</h2>
                <GoldDivider short />
                <p className="lead" style={{ textAlign: 'center' }}>
                  {t('welcome.body')}
                </p>
                <Link className="btn btn-teal" href={routes.join}>
                  {t('welcome.join')}
                </Link>
              </div>
            </section>
          </VisitorsOnly>
        </Suspense>

        <GoldDivider />

        <Covenant />
      </main>
    </SiteShell>
  );
}
