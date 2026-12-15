import { SiteShell } from '@/components/SiteShell';

/** Header, footer and tab bar stay in place while results load or fail. */
export default function SearchLayout({ children }: LayoutProps<'/search'>) {
  return (
    <SiteShell variant="member" activeTab="stays">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
