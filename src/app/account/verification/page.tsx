import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/Badge';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('accountVerification') };
}

/** Stays or events needed for the Trusted tier (proposal, decision D-13). */
const TRUSTED_STAYS = 3;

async function VerificationPageContent() {
  const t = await getTranslations('account.tiers');
  const tc = await getTranslations('common');
  const member = await getCurrentMember();
  const verified = member.tier !== 'pending';

  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <span>
            <Badge tone="proposal">{t('proposal')}</Badge>
          </span>
          <section className="card">
            <h2 className="h4">{t('contactTitle')}</h2>
            <p>{t('contactBody')}</p>
          </section>
          <section className="card">
            <h2 className="h4">{t('verifiedTitle')}</h2>
            <span>
              {verified ? (
                <VerifiedBadge
                  label={tc('verified')}
                  detail={
                    member.checkedOn
                      ? tc('checked', { date: formatDayMonth(member.checkedOn) })
                      : undefined
                  }
                />
              ) : (
                <VerifiedBadge tier="pending" label={t('notVerified')} />
              )}
            </span>
            <p>{t('verifiedBody')}</p>
            {!verified && (
              <Link className="btn btn-teal" href={routes.verify(routes.accountVerification)}>
                {t('startCheck')}
              </Link>
            )}
          </section>
          <section className="card">
            <h2 className="h4">{t('trustedTitle')}</h2>
            <p>{t('trustedBody')}</p>
            <span>
              <VerifiedBadge
                tier={member.tier === 'trusted' ? 'trusted' : 'pending'}
                label={t('progress', {
                  done: Math.min(member.completedStays, TRUSTED_STAYS),
                  total: TRUSTED_STAYS,
                })}
                detail={t('progressDetail')}
              />
            </span>
          </section>
        </div>
      </main>
    </SiteShell>
  );
}

/** Reads who is signed in, so the page renders inside Suspense. */
export default function VerificationPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <VerificationPageContent />
    </Suspense>
  );
}
