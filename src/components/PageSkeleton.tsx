import { SiteShell, type MemberTab } from './SiteShell';

/** The page frame while a members-only page reads who is signed in. */
export function PageSkeleton({ activeTab }: { activeTab?: MemberTab }) {
  return (
    <SiteShell activeTab={activeTab}>
      <main className="wrap main tight">
        <div className="narrow col">
          <div className="skel" style={{ height: 360 }} />
        </div>
      </main>
    </SiteShell>
  );
}
