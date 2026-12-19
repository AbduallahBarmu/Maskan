import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('messages') };
}

/** No chat open: the middle pane asks her to choose one (phones show only the list). */
export default async function MessagesPage() {
  const t = await getTranslations('messages');
  return (
    <section className="mx-empty">
      <Pattern />
      <div>
        <span className="seal" aria-hidden="true">
          <Icon name="chat" size={36} />
        </span>
        <h2>{t('chooseTitle')}</h2>
        <p>{t('chooseBody')}</p>
      </div>
    </section>
  );
}
