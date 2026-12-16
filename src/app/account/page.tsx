import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { MyTrips, MyTripsSkeleton } from '@/features/account/MyTrips';
import { RoleModes } from '@/features/account/RoleModes';
import { formatDayMonth } from '@/lib/listings';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('account') };
}

export default async function AccountPage() {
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
  ] as const;

  return (
    <SiteShell variant="member" activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="sr-only">{t('title')}</h1>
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
                  {t('roleLine', { role: t(`roles.${member.roles[0]}`), city: member.city })}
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

          <Suspense fallback={<MyTripsSkeleton />}>
            <MyTrips memberId={member.id} />
          </Suspense>

          <section className="card">
            <h2 className="h4">{t('yourRoles')}</h2>
            <RoleModes roles={member.roles} />
            <div className="row">
              <Link className="btn btn-line" href={routes.hosting}>
                {t('openHosting')}
              </Link>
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
            <div className="li">
              <span>{t('links.language')}</span>
              <span className="row" style={{ gap: 8 }}>
                <Badge tone="on">English</Badge>
                <Link className="link" href={routes.listingAr(ARABIC_SAMPLE_LISTING)} lang="ar">
                  العربية
                </Link>
              </span>
            </div>
          </section>
        </div>
      </main>
    </SiteShell>
  );
}
