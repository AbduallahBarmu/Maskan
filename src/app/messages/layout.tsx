import { SiteShell } from '@/components/SiteShell';

/** The shell stays on screen while a chat loads or fails to load. */
export default function MessagesLayout({ children }: LayoutProps<'/messages'>) {
  return (
    <SiteShell variant="member" activeTab="messages">
      <main className="wrap main tight">{children}</main>
    </SiteShell>
  );
}
