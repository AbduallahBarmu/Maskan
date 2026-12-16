import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { InfoPage } from '@/features/info/InfoPage';
import { routes } from '@/lib/routes';

const ids = ['verify', 'book', 'pay', 'cancel', 'plans', 'report', 'share', 'data'] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('info.help');
  return { title: t('metadata') };
}

export default async function HelpPage() {
  const t = await getTranslations('info.help');
  return (
    <InfoPage
      title={t('title')}
      lead={t('lead')}
      sections={ids.map((id) => ({
        id,
        title: t(`questions.${id}.q`),
        body: t(`questions.${id}.a`),
      }))}
      footer={
        <>
          <p>{t('contact')}</p>
          <div>
            <Link className="btn btn-line" href={routes.report({ kind: 'general' })}>
              {t('report')}
            </Link>
          </div>
        </>
      }
    />
  );
}
