import { SiteShell } from '@/components/SiteShell';
import { languageNames, type Locale } from '@/i18n/locales';
import { routes } from '@/lib/routes';

/** Shown while a listing streams in. Mirrors the page layout; the chrome stays real. */
export function ListingPageSkeleton({ locale = 'en' }: { locale?: Locale }) {
  return (
    <SiteShell
      variant="member"
      locale={locale}
      activeTab="stays"
      languageLink={
        locale === 'ar' ? { href: routes.search, label: languageNames.en, lang: 'en' } : undefined
      }
    >
      <main className="wrap main tight" aria-busy="true">
        <div className="col" style={{ gap: 14 }}>
          <div className="skel" style={{ width: 140 }} />
          <div className="skel" style={{ width: 220 }} />
          <div className="skel" style={{ height: 44, width: '50%' }} />
        </div>
        <div className="gallery" aria-hidden="true">
          <div className="ph skel" />
          <div className="ph skel" />
          <div className="ph skel" />
        </div>
        <div className="split">
          <div className="col">
            <div className="skel" style={{ height: 80 }} />
            <div className="skel" style={{ width: '70%' }} />
            <div className="skel" style={{ width: '60%' }} />
          </div>
          <div className="card lift">
            <div className="skel" style={{ height: 38, width: '40%' }} />
            <div className="skel" style={{ height: 52 }} />
            <div className="skel" style={{ height: 52 }} />
          </div>
        </div>
      </main>
    </SiteShell>
  );
}
