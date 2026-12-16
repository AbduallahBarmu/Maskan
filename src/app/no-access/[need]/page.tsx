import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/EmptyState';
import { SiteShell } from '@/components/SiteShell';
import { routes } from '@/lib/routes';

const needs = ['traveler', 'host', 'staff'] as const;
type Need = (typeof needs)[number];

export function generateStaticParams() {
  return needs.map((need) => ({ need }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('noAccess');
  return { title: t('metadata') };
}

/** Where the proxy sends an account that opened a page its role does not allow. */
export default async function NoAccessPage({ params }: PageProps<'/no-access/[need]'>) {
  const { need } = await params;
  if (!needs.includes(need as Need)) notFound();
  const t = await getTranslations('noAccess');
  return (
    <SiteShell>
      <main className="wrap main tight">
        <EmptyState
          headingLevel={1}
          title={t(`${need as Need}.title`)}
          body={t(`${need as Need}.body`)}
          actions={
            <Link className="btn btn-teal" href={routes.memberHome}>
              {t('home')}
            </Link>
          }
        />
      </main>
    </SiteShell>
  );
}
