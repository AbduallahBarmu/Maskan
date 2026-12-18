import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { Avatar } from '@/components/Avatar';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { Alerts } from '@/features/account/Alerts';
import { HostingSection, HostingSectionSkeleton } from '@/features/account/HostingSection';
import { MyTrips, MyTripsSkeleton } from '@/features/account/MyTrips';
import { SavedStays, SavedStaysSkeleton } from '@/features/account/SavedStays';
import { RoleModes } from '@/features/account/RoleModes';
import { isAccountMode, type AccountMode } from '@/lib/account-rules';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { signOutAction } from '@/server/actions/auth';
import { getCurrentMember } from '@/server/services/session';
import { StandingBanner } from '@/features/safety/StandingBanner';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('account') };
}

async function AccountPageContent() {
  const t = await getTranslations('account');
  const tc = await getTranslations('common');
  const member = await getCurrentMember();

  const links = [
    { key: 'public', href: routes.member(member.id) },
    { key: 'edit', href: routes.accountProfile },
    { key: 'tiers', href: routes.accountVerification },
    { key: 'privacy', href: routes.accountPrivacy },
    { key: 'contacts', href: routes.accountContacts },
    { key: 'reviews', href: routes.accountReviews },
    { key: 'reports', href: routes.myReports },
  ] as const;

  // Ordering follows only a mode she saved; until then the page is as it always was.
  const mode = member.mode;
  const chipMode: AccountMode =
    mode ?? member.roles.find((r): r is AccountMode => isAccountMode(r)) ?? 'traveler';
  const hosting = (member.roles.includes('host') || mode === 'host') && (
    <Suspense fallback={<HostingSectionSkeleton />}>
      <HostingSection hostId={member.id} />
    </Suspense>
  );
  const trips = (
    <Suspense fallback={<MyTripsSkeleton />}>
      <MyTrips
        memberId={member.id}
        traveler={member.roles.includes('traveler')}
        eventsFirst={mode === 'organizer'}
      />
    </Suspense>
  );

  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="sr-only">{t('title')}</h1>
          <StandingBanner member={member} />
          <section className="card">
            <div className="row">
              <Avatar
                name={member.firstName}
                photo={member.photo}
                size="lg"
                verified={member.tier !== 'pending'}
              />
              <div className="col-s">
                <h2 className="h3">{member.firstName}</h2>
                <p className="meta">
                  {t('roleLine', {
                    role: member.roles.map((r) => t(`roles.${r}`)).join(' · '),
                    city: member.city,
                  })}
                </p>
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
              </div>
            </div>
          </section>

          {/* The side she chose leads; otherwise requests waiting on a host come first. */}
          {mode === 'organizer' ? (
            <>
              {trips}
              {hosting}
            </>
          ) : (
            <>
              {hosting}
              {trips}
            </>
          )}

          <Suspense fallback={<SavedStaysSkeleton />}>
            <SavedStays memberId={member.id} />
          </Suspense>

          <Suspense fallback={null}>
            <Alerts memberId={member.id} />
          </Suspense>

          <section className="card">
            <h2 className="h4">{t('yourRoles')}</h2>
            <RoleModes mode={chipMode} />
            <div className="row">
              <Link className="btn btn-line" href={routes.createEvent}>
                {t('createEvent')}
              </Link>
            </div>
          </section>

          <section className="card">
            {links.map((link) => (
              <div key={link.key} className="li">
                <span>{t(`links.${link.key}`)}</span>
                <Link
                  className="btn btn-line btn-sm"
                  href={link.href}
                  aria-label={`${tc('open')}: ${t(`links.${link.key}`)}`}
                >
                  {tc('open')}
                </Link>
              </div>
            ))}
          </section>
          <form action={signOutAction}>
            <button type="submit" className="btn btn-line">
              {t('signOut')}
            </button>
          </form>
        </div>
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
