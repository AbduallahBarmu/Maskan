import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Pattern } from '@/components/Pattern';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { AccountDashboard, AccountDashboardSkeleton } from '@/features/account/AccountDashboard';
import { UnreadNotices } from '@/features/account/Notices';
import { RoleModes } from '@/features/account/RoleModes';
import { CreateListingButton } from '@/features/hosting/CreateListingButton';
import { StandingBanner } from '@/features/safety/StandingBanner';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getAccountSides } from '@/server/services/account';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('account') };
}

async function AccountPageContent() {
  const t = await getTranslations('account');
  const tc = await getTranslations('common');
  const member = await getCurrentMember();
  const { sides, mode } = await getAccountSides(member);

  // The one thing to start on this side; hosts who cannot host see her account as a traveler.
  const start =
    mode === 'host' ? (
      <CreateListingButton className="btn btn-teal btn-sm" label={t('home.newListing')} />
    ) : mode === 'organizer' ? (
      <Link className="btn btn-teal btn-sm" href={routes.createEvent}>
        <Icon name="plus" />
        {t('home.createEvent')}
      </Link>
    ) : member.roles.includes('traveler') ? (
      <Link className="btn btn-teal btn-sm" href={routes.search}>
        <Icon name="plus" />
        {t('home.findStay')}
      </Link>
    ) : null;

  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight acc">
        <h1 className="sr-only">{t('title')}</h1>
        <StandingBanner member={member} />
        <section className="acc-hero" aria-labelledby="acc-greeting">
          <Pattern fade />
          <div className="acc-who">
            <Avatar
              name={member.firstName}
              photo={member.photo}
              size="lg"
              verified={member.tier !== 'pending'}
            />
            <div className="col-s">
              <span className="eyebrow">{t('home.eyebrow')}</span>
              <h2 className="acc-greet" id="acc-greeting">
                {t('home.greeting', { name: member.firstName })}
              </h2>
              <p className="meta acc-meta">
                <span>
                  {t('roleLine', {
                    role: member.roles.map((r) => t(`roles.${r}`)).join(' · '),
                    city: member.city,
                  })}
                </span>
                {member.tier !== 'pending' ? (
                  <VerifiedBadge
                    tier={member.tier}
                    label={tc('verified')}
                    detail={
                      member.checkedOn
                        ? tc('checked', { date: formatDayMonth(member.checkedOn) })
                        : undefined
                    }
                  />
                ) : (
                  <VerifiedBadge tier="pending" label={t('tiers.notVerified')} />
                )}
              </p>
            </div>
          </div>
          <div className="acc-ctl">
            {sides.length > 1 && <RoleModes mode={mode} sides={sides} />}
            <div className="row acc-row">
              <Link className="btn btn-line btn-sm" href={routes.member(member.id)}>
                <Icon name="user" />
                {t('home.viewProfile')}
              </Link>
              {start}
            </div>
          </div>
        </section>
        <Suspense fallback={null}>
          <UnreadNotices memberId={member.id} />
        </Suspense>
        <Suspense fallback={<AccountDashboardSkeleton />}>
          <AccountDashboard member={member} mode={mode} />
        </Suspense>
      </main>
    </SiteShell>
  );
}

/** Reads who is signed in, so the page renders inside Suspense. */
export default function AccountPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <AccountPageContent />
    </Suspense>
  );
}
