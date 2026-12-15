import Link from 'next/link';
import { Icon } from './Icon';
import { Pattern } from './Pattern';
import { SiteShell, type MemberTab } from './SiteShell';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';

export interface ComingSoonProps {
  title: string;
  body: string;
  activeTab?: MemberTab;
}

/**
 * Placeholder for screens designed in the prototype but not built yet
 * (sign up, hosting, messaging, travel plans, events, profiles, reporting).
 * TODO: replace each with the real screen from the design canvas.
 */
export function ComingSoon({ title, body, activeTab }: ComingSoonProps) {
  return (
    <SiteShell
      variant="member"
      activeTab={activeTab}
      languageLink={{ href: routes.listingAr(ARABIC_SAMPLE_LISTING), label: 'العربية', lang: 'ar' }}
    >
      <main className="wrap main tight">
        <div className="panel ivory narrow center">
          <Pattern fade />
          <div className="col center" style={{ gap: 16 }}>
            <span style={{ color: 'var(--gold)' }}>
              <Icon name="moon" size={44} />
            </span>
            <h1 className="h3">{title}</h1>
            <p className="meta">{body}</p>
            <Link className="btn btn-teal" href={routes.search}>
              Find a stay
            </Link>
          </div>
        </div>
      </main>
    </SiteShell>
  );
}
