import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { GoldDivider } from '@/components/GoldDivider';
import { Icon, type IconName } from '@/components/Icon';
import { PalmLeaves } from '@/components/PalmLeaves';
import { Photo } from '@/components/Photo';
import { SiteShell } from '@/components/SiteShell';
import { Covenant } from '@/features/landing/Covenant';
import { getViewer } from '@/server/services/session';
import { NoticesBanner } from '@/features/account/Notices';
import { NewsBanner } from '@/features/news/NewsBanner';
import { StandingBanner } from '@/features/safety/StandingBanner';
import { routes } from '@/lib/routes';

const ways = [
  { id: 'stay', photo: '/images/room-university.jpg', href: routes.search },
  { id: 'travel', photo: '/images/istanbul.jpg', href: routes.plans },
  { id: 'belong', photo: '/images/belong-meal.jpg', href: routes.events },
] as const;

const hostPerks = [
  { id: 'price', icon: 'coin' },
  { id: 'verified', icon: 'users' },
  { id: 'address', icon: 'lock' },
  { id: 'prayer', icon: 'moon' },
] as const satisfies ReadonlyArray<{ id: string; icon: IconName }>;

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

  return (
    <SiteShell activeTab="home">
      <main className="wrap main home">
        <Suspense fallback={null}>
          <MemberStanding />
        </Suspense>
        <section className="hero">
          <div className="col" style={{ gap: 0 }}>
            <span className="eyebrow">{t('eyebrow')}</span>
            <h1 className="h1">{t.rich('title', { em: (chunks) => <em>{chunks}</em> })}</h1>
            <p className="script">{t('tagline')}</p>
            <p className="lead">{t('lead')}</p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.search}>
                {t('findStay')}
                <Icon name="arrowRight" />
              </Link>
              <Suspense fallback={null}>
                <VisitorsOnly>
                  <Link className="btn btn-outline" href={routes.join}>
                    {t('join')}
                  </Link>
                </VisitorsOnly>
              </Suspense>
            </div>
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
              sizes="(max-width: 959px) 100vw, 440px"
              eager
            />
            <div className="float">
              <Avatar name="Maryam" photo="/images/host-maryam.jpg" verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="b">{t('heroHost')}</span>
                <span className="small">{t('heroHostMeta')}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="col" style={{ gap: 40 }} aria-labelledby="ways-title">
          <div className="ways-head">
            <div className="col" style={{ gap: 14 }}>
              <span className="eyebrow">{t('waysEyebrow')}</span>
              <h2 className="h2" id="ways-title">
                {t('waysTitle')}
              </h2>
            </div>
            <p className="script">{t('waysTagline')}</p>
          </div>
          <div className="g3">
            {ways.map((way) => (
              <article key={way.id} className="way">
                <Photo
                  className="way-photo"
                  src={way.photo}
                  alt=""
                  sizes="(max-width: 959px) 100vw, 400px"
                >
                  <h3 className="way-name">{t(`ways.${way.id}.eyebrow`)}</h3>
                </Photo>
                <div className="way-body">
                  <p className="script">{t(`ways.${way.id}.title`)}</p>
                  <p className="meta">{t(`ways.${way.id}.body`)}</p>
                  <Link className="link" href={way.href}>
                    {t(`ways.${way.id}.cta`)}
                    <Icon name="arrowRight" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="hosts" aria-labelledby="hosts-title">
          <PalmLeaves />
          <figure className="postcard">
            <Photo
              src="/images/host-portrait.jpg"
              alt={t('hosts.photoAlt')}
              sizes="(max-width: 959px) 100vw, 480px"
            />
            <figcaption>{t('hosts.caption')}</figcaption>
          </figure>
          <div className="host-card">
            <span className="eyebrow">{t('hosts.eyebrow')}</span>
            <h2 className="h2" id="hosts-title">
              {t('hosts.title')}
            </h2>
            <p className="lead">{t('hosts.lead')}</p>
            <ul className="perks">
              {hostPerks.map((perk) => (
                <li key={perk.id}>
                  <span className="perk-tile" aria-hidden="true">
                    <Icon name={perk.icon} size={18} />
                  </span>
                  {t(`hosts.perks.${perk.id}`)}
                </li>
              ))}
            </ul>
            <div className="row">
              <Link className="btn btn-gold" href={routes.hosting}>
                {t('hosts.create')}
              </Link>
              <Link className="btn btn-outline" href={routes.guidelines}>
                {t('hosts.guidelines')}
              </Link>
            </div>
          </div>
        </section>

        <Suspense fallback={null}>
          <VisitorsOnly>
            <section className="welcome" id="welcome" aria-labelledby="welcome-title">
              <div className="col" style={{ gap: 0 }}>
                <span className="eyebrow">{t('welcome.eyebrow')}</span>
                <h2 className="h2" id="welcome-title">
                  {t('welcome.title')}
                </h2>
                <p className="meta">{t('welcome.body')}</p>
                <div className="row">
                  <Link className="btn btn-teal" href={routes.join}>
                    {t('welcome.join')}
                  </Link>
                </div>
              </div>
              <div className="welcome-rule" aria-hidden="true" />
              <div className="stamp-side" aria-hidden="true">
                <Photo className="stamp" src="/images/room-sea.jpg" alt="" sizes="150px" />
                <div className="post-lines">
                  <span />
                  <span />
                  <span />
                </div>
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
