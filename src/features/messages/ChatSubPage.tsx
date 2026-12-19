import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';

/** Report and block open in the middle pane, with a way back to the chat. */
export async function ChatSubPage({
  threadId,
  children,
}: {
  /** Leave out while the page loads. */
  threadId?: string;
  children: ReactNode;
}) {
  const t = await getTranslations('messages');
  return (
    <section className="mx-chat mx-page">
      <div className="mx-page-body">
        {threadId && (
          <Link className="quiet link" href={routes.thread(threadId)}>
            <Icon name="arrowLeft" size={16} />
            {t('backToChat')}
          </Link>
        )}
        {children}
      </div>
    </section>
  );
}
