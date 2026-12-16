import { SiteShell } from '@/components/SiteShell';

/** The Trips tab is for finding travel plans to join; her own trips are on her account. */
export default function PlansLayout({ children }: LayoutProps<'/plans'>) {
  return (
    <SiteShell variant="member" activeTab="trips">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
