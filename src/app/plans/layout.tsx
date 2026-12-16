import { SiteShell } from '@/components/SiteShell';

/** Travel plans live under the Trips tab, beside her stays. */
export default function PlansLayout({ children }: LayoutProps<'/plans'>) {
  return (
    <SiteShell variant="member" activeTab="trips">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
