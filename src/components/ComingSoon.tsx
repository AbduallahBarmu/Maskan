import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type messages from '../../messages/en.json';
import { routes } from '@/lib/routes';
import { EmptyState } from './EmptyState';
import { SiteShell, type MemberTab } from './SiteShell';

export type PlaceholderPage = keyof (typeof messages)['placeholders'];

export interface ComingSoonProps {
  page: PlaceholderPage;
  activeTab?: MemberTab;
}

/**
 * Placeholder for screens designed in the prototype but not built yet
 * (sign up, hosting, messaging, travel plans, events, profiles, reporting).
 * TODO: replace each with the real screen from the design canvas (Phase 1 stages 1.2 to 1.8).
 */
export async function ComingSoon({ page, activeTab }: ComingSoonProps) {
  const t = await getTranslations('placeholders');
  const tc = await getTranslations('common');
  return (
    <SiteShell variant="member" activeTab={activeTab}>
      <main className="wrap main tight">
        <EmptyState
          headingLevel={1}
          title={t(`${page}.title`)}
          body={t(`${page}.body`)}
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
