import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';
import { HostingNav } from './HostingNav';

/** Hosting is part of her account: the way back, the title, the badge and the sections. */
export async function HostingHeader({ title }: { title: string }) {
  const t = await getTranslations('hosting');
  return (
    <>
      <Link className="quiet link" href={routes.account}>
        <Icon name="arrowLeft" size={16} />
        {t('backToAccount')}
      </Link>
      <div className="between">
        <h1 className="d2">{title}</h1>
        <Badge tone="on">{t('mode')}</Badge>
      </div>
      <HostingNav />
    </>
  );
}
