import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { signOutAction } from '@/server/actions/auth';
import { getCurrentMember } from '@/server/services/session';

const adminAreas = [
  'queues',
  'casePage',
  'holds',
  'members',
  'staff',
  'settings',
  'overview',
  'auditLog',
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return { title: t('metadata') };
}

/**
 * The admin console, open to staff only (src/lib/permissions.ts). For now it says what
 * an admin will do here. TODO(Stage 1.8): the console screens from the design.
 */
async function AdminContent() {
  const t = await getTranslations('admin');
  const ta = await getTranslations('account');
  const staff = await getCurrentMember('staff');
  return (
    <SiteShell>
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="t1">{t('title')}</h1>
          <p>
            {t('signedInAs', {
              name: staff.firstName,
              role: staff.roles.map((r) => ta(`roles.${r}`)).join(' · '),
            })}
          </p>
          <section className="card">
            <p>{t('intro')}</p>
            <ul className="col-s" style={{ listStyle: 'disc', paddingInlineStart: '1.2em' }}>
              {adminAreas.map((area) => (
                <li key={area}>{t(`can.${area}`)}</li>
              ))}
            </ul>
            <p className="muted">{t('rules')}</p>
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

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminContent />
    </Suspense>
  );
}
