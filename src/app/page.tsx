import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Icon, type IconName } from '@/components/Icon';
import { NotebookFilters, NotebookLink } from '@/components/NotebookLink';
import { PalmLeaves } from '@/components/PalmLeaves';
import { Photo } from '@/components/Photo';
import { PushLink } from '@/components/PushButton';
import { SiteShell } from '@/components/SiteShell';
import { Covenant } from '@/features/landing/Covenant';
import { getViewer } from '@/server/services/session';
import { NoticesBanner } from '@/features/account/Notices';
import { NewsBanner } from '@/features/news/NewsBanner';
import { StandingBanner } from '@/features/safety/StandingBanner';
import { routes } from '@/lib/routes';

/** The three doors at the top of the page. */
const ways = [
  { id: 'stay', photo: '/images/room-university.jpg', href: routes.search },
  { id: 'travel', photo: '/images/istanbul.jpg', href: routes.plans },
  { id: 'belong', photo: '/images/belong-meal.jpg', href: routes.events },
] as const;

const safety = [
  { id: 'id', icon: 'shield' },
  { id: 'address', icon: 'lock' },
  { id: 'reports', icon: 'flag' },
] as const satisfies ReadonlyArray<{ id: string; icon: IconName }>;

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
    <div className="wrap hm-notices">
      <StandingBanner member={me} />
      <NoticesBanner memberId={me.id} />
      <NewsBanner member={me} />
    </div>
  ) : null;
}

/** The button to join, for visitors only: members have joined already. */
async function VisitorsOnly({ children }: { children: ReactNode }) {
  return (await getViewer()) ? null : children;
}

/** Visitors can join; a member has joined, so she gets the rules the text speaks of. */
async function WelcomeLink() {
  const [me, t] = await Promise.all([getViewer(), getTranslations('landing.welcome')]);
  return (
    <NotebookLink
      href={me ? routes.guidelines : routes.join}
      label={t(me ? 'guidelines' : 'join')}
    />
  );
}

/** The main page, for visitors and, once signed in, members' Home. */
export default async function LandingPage() {
  const t = await getTranslations('landing');

  return (
    <SiteShell activeTab="home">
      <main className="home">
        <NotebookFilters />
        <Suspense fallback={null}>
          <MemberStanding />
        </Suspense>

        <div className="wrap hm-top">
          <section className="hm-hero">
            <h1 className="h1">{t('title')}</h1>
            <div>
              <p className="lead">{t('lead')}</p>
              <div className="row">
                <NotebookLink href={routes.search} label={t('findStay')} />
                <Suspense fallback={null}>
                  <VisitorsOnly>
                    <Link className="btn btn-outline" href={routes.join}>
                      {t('join')}
                    </Link>
                  </VisitorsOnly>
                </Suspense>
              </div>
            </div>
          </section>

          <section aria-labelledby="ways-title">
            <h2 className="sr-only" id="ways-title">
              {t('waysTitle')}
            </h2>
            <div className="hm-doors">
              {ways.map((way) => (
                <article key={way.id} className={`hm-door ${way.id}`}>
                  <Photo
                    className="hm-arch"
                    src={way.photo}
                    alt=""
                    sizes="(max-width: 639px) 100vw, 400px"
                    eager
                  />
                  <h3>{t(`ways.${way.id}.name`)}</h3>
                  <p className="meta">{t(`ways.${way.id}.body`)}</p>
                  {/* Covers the whole door, so the photo opens it too. */}
                  <Link className="link" href={way.href}>
                    {t(`ways.${way.id}.cta`)}
                  </Link>
                </article>
              ))}
            </div>
          </section>
        </div>

        <Covenant />

        <section className="hosts" aria-labelledby="hosts-title">
          <PalmLeaves />
          <div className="wrap">
            <Photo
              className="hm-arch"
              src="/images/host-portrait.jpg"
              alt={t('hosts.photoAlt')}
              sizes="(max-width: 959px) 100vw, 520px"
            />
            <div className="host-card">
              <h2 className="h2" id="hosts-title">
                {t('hosts.title')}
              </h2>
              <p className="lead">{t('hosts.lead')}</p>
              <ul className="hm-facts">
                {hostPerks.map((perk) => (
                  <li key={perk.id}>
                    <Icon name={perk.icon} size={22} />
                    {t(`hosts.perks.${perk.id}`)}
                  </li>
                ))}
              </ul>
              <PushLink href={routes.guidelines} label={t('hosts.guidelines')} />
            </div>
          </div>
        </section>

        <section className="wrap welcome" id="welcome" aria-labelledby="welcome-title">
          <div>
            <h2 className="h2" id="welcome-title">
              {t('welcome.title')}
            </h2>
            <p className="lead">{t('welcome.body')}</p>
            <ul className="hm-facts">
              {safety.map((fact) => (
                <li key={fact.id}>
                  <Icon name={fact.icon} size={22} />
                  {t(`trustline.${fact.id}`)}
                </li>
              ))}
            </ul>
            <div className="row hm-next">
              <Suspense fallback={null}>
                <WelcomeLink />
              </Suspense>
            </div>
          </div>
          <Photo
            src="/images/hero-breakfast.jpg"
            alt={t('heroAlt')}
            sizes="(max-width: 959px) 100vw, 640px"
          />
        </section>
      </main>
    </SiteShell>
  );
}
