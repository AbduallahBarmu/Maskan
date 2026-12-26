import { SiteShell } from '@/components/SiteShell';

/** Shown while a listing streams in. Mirrors the page layout; the chrome stays real. */
export function ListingPageSkeleton() {
  return (
    <SiteShell activeTab="stays">
      <main className="wrap main tight lp" aria-busy="true">
        <div className="col" style={{ gap: 14 }}>
          <div className="skel" style={{ width: 140 }} />
          <div className="skel" style={{ width: 220 }} />
          <div className="skel" style={{ height: 44, width: '50%' }} />
        </div>
        <div className="pc-skel skel" aria-hidden="true" />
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
