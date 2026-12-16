import { SiteShell } from '@/components/SiteShell';

/** Events live under the Trips tab, beside travel plans. */
export default function EventsLayout({ children }: LayoutProps<'/events'>) {
  return (
    <SiteShell variant="member" activeTab="trips">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
