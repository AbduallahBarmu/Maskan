import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { NextStay } from '@/features/stays/NextStay';
import { routes } from '@/lib/routes';
import { getCurrentMember } from '@/server/services/session';
import { StandingBanner } from '@/features/safety/StandingBanner';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('memberHome') };
}

/** The first screen after sign up, and the Home tab for members. */
async function MemberHomePageContent() {
  const t = await getTranslations('memberHome');
  const member = await getCurrentMember();
  return (
    <SiteShell activeTab="home">
      <main className="wrap main col-l">
        <StandingBanner member={member} />
        <section className="panel ivory col">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 className="d2">{t('title', { name: member.firstName })}</h1>
          <p className="lead">{t('lead')}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.search}>
              {t('search')}
            </Link>
            <Link className="btn btn-line" href={routes.hosting}>
              {t('createListing')}
            </Link>
            <Link className="btn btn-line" href={routes.plans}>
              {t('postPlan')}
            </Link>
          </div>
        </section>
        <div className="g2">
          <section className="card">
            <h2 className="h3">{t('staysTitle')}</h2>
            <Suspense fallback={<div className="skel" style={{ height: 124 }} />}>
              <NextStay memberId={member.id} />
            </Suspense>
          </section>
          <section className="card">
            <h2 className="h3">{t('eventsTitle', { city: member.city })}</h2>
            <p className="muted">{t('eventsEmpty')}</p>
            <Link className="btn btn-line" href={routes.events} style={{ alignSelf: 'flex-start' }}>
              {t('seeEvents')}
            </Link>
          </section>
        </div>
      </main>
    </SiteShell>
  );
}

/** Reads who is signed in, so the page renders inside Suspense. */
export default function MemberHomePage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="home" />}>
      <MemberHomePageContent />
    </Suspense>
  );
}
