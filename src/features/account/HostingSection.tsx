import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { getDashboard } from '@/server/services/hosting';

const links = [
  { key: 'today', href: routes.hosting },
  { key: 'listings', href: routes.hostingListings },
  { key: 'calendar', href: routes.hostingCalendar },
  { key: 'reviews', href: routes.hostingReviews },
] as const;

/** Her hosting, inside her account: what waits on her and the way into each part. */
export async function HostingSection({ hostId }: { hostId: string }) {
  await connection();
  const t = await getTranslations('account.hostingSection');
  const tc = await getTranslations('common');
  const dash = await getDashboard(hostId, new Date());
  const waiting = dash.needsAnswer.length;
  return (
    <section className="card" aria-labelledby="hosting-section">
      <div className="between">
        <h2 className="h4" id="hosting-section">
          {t('title')}
        </h2>
        {waiting > 0 && <span className="badge badge-on">{t('waiting', { count: waiting })}</span>}
      </div>
      {!dash.hasListings && <p className="muted">{t('noListings')}</p>}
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
  );
}

export function HostingSectionSkeleton() {
  return <div className="card skel" style={{ minHeight: 240 }} />;
}
