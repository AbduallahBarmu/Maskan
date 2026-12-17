import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/EmptyState';
import { SiteShell } from '@/components/SiteShell';
import { routes } from '@/lib/routes';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  const tc = await getTranslations('common');
  return (
    <SiteShell>
      <main className="wrap main tight">
        <EmptyState
          headingLevel={1}
          title={t('title')}
          body={t('body')}
          actions={
            <Link className="btn btn-teal" href={routes.search}>
              {tc('findStay')}
            </Link>
          }
        />
      </main>
    </SiteShell>
  );
}
