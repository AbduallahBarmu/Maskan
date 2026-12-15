import { SiteShell } from '@/components/SiteShell';

/** The shell stays on screen while a stay loads or fails to load. */
export default function TripsLayout({ children }: LayoutProps<'/trips'>) {
  return (
    <SiteShell variant="member" activeTab="trips">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
