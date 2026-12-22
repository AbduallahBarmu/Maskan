import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { MessageActions, OpenChat } from '@/features/admin/ContentForms';
import { AdminHead } from '@/features/admin/ui';
import { flagScore, staffCan } from '@/lib/admin-rules';
import { chatOpenFor, chatView } from '@/server/services/admin/content';
import { requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.chat');
  return { title: t('metadata') };
}

/**
 * A flagged, reported or disputed chat. It opens only after the staff member chose to
 * read it, which is logged; the read stays open for 30 minutes.
 */
async function FlaggedChatContent({ params, searchParams }: PageProps<'/admin/flagged/chat/[id]'>) {
  await connection();
  const { staff } = await requireStaff('readChat');
  const { id } = await params;
  const { message: focus, case: caseId } = await searchParams;
  const view = await chatView(id);
  if (!view) notFound();
  const t = await getTranslations('admin.chat');
  const title = Object.values(view.names).join(' and ');
  const open = await chatOpenFor(staff.id, id, new Date());
  if (!open) {
    return (
      <>
        <AdminHead eyebrow={t('eyebrow')} title={t('title', { names: title })} />
        <section className="card" style={{ maxWidth: 640 }}>
          <OpenChat threadId={id} caseId={typeof caseId === 'string' ? caseId : undefined} />
        </section>
      </>
    );
  }
  const selected =
    view.thread.messages.find((m) => m.id === focus && view.flaggedIds.includes(m.id)) ??
    view.thread.messages.find((m) => view.flaggedIds.includes(m.id));
  const [left, right] = view.thread.memberIds;
  const time = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  return (
    <>
      <Link
        className="link"
        href={typeof caseId === 'string' ? `/admin/reports/${caseId}` : '/admin/flagged'}
      >
        {t('back')}
      </Link>
      <AdminHead eyebrow={t('eyebrow')} title={t('title', { names: title })} />
      <div className="watch" role="note">
        <span>{t('logged', { name: view.names[right] ?? '' })}</span>
      </div>
      <div className="case">
        <section className="card" aria-label={t('messages')}>
          <ol className="col-s" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 10 }}>
            {view.thread.messages.map((m) => {
              const flagged = view.flaggedIds.includes(m.id);
              return (
                <li
                  key={m.id}
                  className={['msg', m.senderId === right ? 'me' : '', flagged ? 'flagged' : '']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="muted">
                    {view.names[m.senderId] ?? t('maskan')} · {time(m.sentAt)}
                    {flagged &&
                      ` · ${t('flaggedScore', { score: flagScore(m.flags ?? []).toFixed(2) })}`}
                  </span>
                  <p style={{ margin: 0 }}>{m.removedAt ? <i>{t('removed')}</i> : m.body}</p>
                </li>
              );
            })}
          </ol>
          <p className="hint">
            {t('sides', { right: view.names[right] ?? '', left: view.names[left] ?? '' })}
          </p>
        </section>
        <aside className="col">
          <section className="card" aria-labelledby="act-title">
            <h2 className="t2" id="act-title">
              {t('act')}
            </h2>
            {selected ? (
              <>
                <blockquote className="note" style={{ margin: 0 }}>
                  <span>“{selected.body}”</span>
                </blockquote>
                <MessageActions
                  threadId={id}
                  messageId={selected.id}
                  canNever={staffCan(staff.role, 'rules')}
                />
              </>
            ) : (
              <p className="muted">{t('nothing')}</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

export default function FlaggedChat(props: PageProps<'/admin/flagged/chat/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FlaggedChatContent {...props} />
    </Suspense>
  );
}
