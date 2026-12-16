import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Note } from '@/components/Note';
import { InfoPage } from '@/features/info/InfoPage';
import { routes } from '@/lib/routes';

const ids = ['check', 'tiers', 'address', 'reviews', 'reports', 'share', 'money'] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('info.trust');
  return { title: t('metadata') };
}

export default async function TrustPage() {
  const t = await getTranslations('info.trust');
  return (
    <InfoPage
      title={t('title')}
      lead={t('lead')}
      sections={ids.map((id) => ({
        id,
        title: t(`sections.${id}.title`),
        body: t(`sections.${id}.body`),
      }))}
      footer={
        <>
          <Note icon="shield">{t('danger')}</Note>
          <div className="row">
            <Link className="btn btn-line" href={routes.report()}>
              {t('report')}
            </Link>
            <Link className="btn btn-ghost" href={routes.guidelines}>
              {t('guidelines')}
            </Link>
          </div>
        </>
      }
    />
  );
}
