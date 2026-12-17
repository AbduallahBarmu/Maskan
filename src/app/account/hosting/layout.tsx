import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { HeldNotice } from '@/features/safety/StandingBanner';
import { canAct } from '@/server/services/reports';
import { getViewer } from '@/server/services/session';

/** While her account is on hold she cannot accept guests or list homes. */
async function HostingHold() {
  const me = await getViewer();
  return me && !canAct(me) ? <HeldNotice /> : null;
}

/** Hosting is part of the account: the Account tab stays lit; its sections sit under the title. */
export default function HostingLayout({ children }: LayoutProps<'/account/hosting'>) {
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <Suspense fallback={null}>
          <HostingHold />
        </Suspense>
        {children}
      </main>
    </SiteShell>
  );
}
