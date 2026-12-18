import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { StaffCheckForm } from '@/features/admin/StaffCheckForm';
import { groupedKey, totpLink } from '@/lib/totp';
import { routes } from '@/lib/routes';
import { signOutAction } from '@/server/actions/auth';
import { getStaffSignedIn } from '@/server/services/session';
import { secondStepFor } from '@/server/services/staff-check';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('staffCheck') };
}

async function StaffCheck() {
  const t = await getTranslations('staffCheck');
  const staff = await getStaffSignedIn();
  if (!staff) notFound();
  if (staff.checked) redirect(routes.admin);
  const step = await secondStepFor(staff.member.id);
  return (
    <SiteShell variant="visitor">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="t2">{step.kind === 'setup' ? t('setupTitle') : t('title')}</h1>
          {step.kind === 'setup' && (
            <section className="card col-s" aria-labelledby="setup-key">
              <p>{t('setupBody')}</p>
              <h2 className="h4" id="setup-key">
                {t('keyLabel')}
              </h2>
              <p className="strong" style={{ fontFamily: 'monospace', letterSpacing: '0.08em' }}>
                {groupedKey(step.secret)}
              </p>
              <p className="hint">{t('keyHint')}</p>
              <div>
                <a
                  className="btn btn-line btn-sm"
                  href={totpLink(step.secret, staff.member.contact || staff.member.firstName)}
                >
                  {t('openApp')}
                </a>
              </div>
            </section>
          )}
          <StaffCheckForm />
          <form action={signOutAction}>
            <button type="submit" className="btn btn-ghost">
              {t('signOut')}
            </button>
          </form>
        </div>
      </main>
    </SiteShell>
  );
}

/** Staff, after signing in: the authenticator code before the console (section 2.2). */
export default function StaffCheckPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffCheck />
    </Suspense>
  );
}
