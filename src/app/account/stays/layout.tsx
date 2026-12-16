import { SiteShell } from '@/components/SiteShell';

/** Her stays live under Account. The shell stays on screen while a stay loads or fails. */
export default function MyStaysLayout({ children }: LayoutProps<'/account/stays'>) {
  return (
    <SiteShell variant="member" activeTab="account">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
