import { SiteShell } from '@/components/SiteShell';

/** Hosting keeps the member header and tab bar; its own sections sit under the title. */
export default function HostingLayout({ children }: LayoutProps<'/hosting'>) {
  return (
    <SiteShell variant="member">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
