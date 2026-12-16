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

/** Hosting keeps the member header and tab bar; its own sections sit under the title. */
export default function HostingLayout({ children }: LayoutProps<'/hosting'>) {
  return (
    <SiteShell>
      <main className="wrap main tight">
        <Suspense fallback={null}>
          <HostingHold />
        </Suspense>
        {children}
      </main>
    </SiteShell>
  );
}
