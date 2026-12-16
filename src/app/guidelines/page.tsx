import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { InfoPage } from '@/features/info/InfoPage';
import { routes } from '@/lib/routes';

const ids = [
  'womenOnly',
  'honest',
  'respect',
  'conduct',
  'money',
  'reviews',
  'consequences',
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('info.guidelines');
  return { title: t('metadata') };
}

export default async function GuidelinesPage() {
  const t = await getTranslations('info.guidelines');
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
        <div className="row">
          <Link className="btn btn-line" href={routes.report()}>
            {t('report')}
          </Link>
          <Link className="btn btn-ghost" href={routes.trust}>
            {t('trust')}
          </Link>
        </div>
      }
    />
  );
}
