import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { ThreadList, ThreadListSkeleton } from '@/features/messages/ThreadList';

/**
 * Three panes: her chats on the left, the open chat in the middle and its stay on the
 * right. The list lives here, so it stays mounted while she moves between chats.
 */
export default function MessagesLayout({ children }: LayoutProps<'/messages'>) {
  return (
    <SiteShell activeTab="messages" fill>
      <main className="mx">
        <Suspense fallback={<ThreadListSkeleton />}>
          <ThreadList />
        </Suspense>
        {children}
      </main>
    </SiteShell>
  );
}
