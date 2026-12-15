import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/Badge';
import { MockHint } from '@/components/MockHint';
import { HostingNav } from './HostingNav';

/** Page title, the "Hosting mode" badge and the hosting sections. */
export async function HostingHeader({ title }: { title: string }) {
  const t = await getTranslations('hosting');
  const tc = await getTranslations('common');
  return (
    <>
      <div className="between">
        <h1 className="d2">{title}</h1>
        <Badge tone="on">{t('mode')}</Badge>
      </div>
      <HostingNav />
      <MockHint>{tc('mockHint', { hint: t('mockHost') })}</MockHint>
    </>
  );
}
