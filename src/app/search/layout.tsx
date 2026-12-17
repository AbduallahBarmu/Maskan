import { SiteShell } from '@/components/SiteShell';

/** Header, footer and tab bar stay in place while results load or fail. Stays run edge to edge. */
export default function SearchLayout({ children }: LayoutProps<'/search'>) {
  return (
    <SiteShell activeTab="stays">
      <main>{children}</main>
    </SiteShell>
  );
}
