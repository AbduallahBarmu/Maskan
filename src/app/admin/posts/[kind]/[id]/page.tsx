import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { PostDecide, PostLive, PostRestore } from '@/features/admin/ContentForms';
import { PostStatusTag } from '@/features/admin/PostStatusTag';
import { AdminHead, DoneNote } from '@/features/admin/ui';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';
import { getPost, type PostView } from '@/server/services/admin/posts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.posts.detail');
  return { title: t('metadata') };
}

/** The section of the list this one is in. */
function listHref(status: PostView['status']): string {
  if (status === 'waiting') return '/admin/posts';
  const refused = status === 'rejected' || status === 'takenDown';
  return `/admin/posts?show=${refused ? 'refused' : 'live'}`;
}

const fullDay = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(day),
  );

async function Facts({ post }: { post: PostView }) {
  const t = await getTranslations('admin.posts');
  const tp = await getTranslations('plans');
  if (post.kind === 'event') {
    const { event } = post;
    return (
      <dl className="dl">
        <dt>{t('detail.when')}</dt>
        <dd>
          {fullDay(event.date)} · {event.startTime}
        </dd>
        <dt>{t('detail.where')}</dt>
        <dd>
          {event.area}, {event.city}
        </dd>
        <dt>{t('detail.meetingPoint')}</dt>
        <dd>{event.meetingPoint}</dd>
        <dt>{t('detail.places')}</dt>
        <dd>{event.capacity}</dd>
      </dl>
    );
  }
  const { plan } = post;
  return (
    <dl className="dl">
      <dt>{t('detail.when')}</dt>
      <dd>
        {fullDay(plan.startDate)} – {fullDay(plan.endDate)}
      </dd>
      <dt>{t('detail.purpose')}</dt>
      <dd>
        {tp(`purposes.${plan.purpose}`)} · {tp(`transports.${plan.transport}`)}
      </dd>
      <dt>{t('detail.places')}</dt>
      <dd>{plan.places}</dd>
      <dt>{t('detail.visible')}</dt>
      <dd>{t(`visibility.${plan.visibility}`)}</dd>
    </dl>
  );
}

/** One trip or event: what she wrote, the reports about it, and what may be decided now. */
async function PostContent({ params, searchParams }: PageProps<'/admin/posts/[kind]/[id]'>) {
  await connection();
  const { staff } = await requireStaff('posts');
  const { kind, id } = await params;
  if (kind !== 'plan' && kind !== 'event') notFound();
  const post = await getPost(staff, kind, id, new Date());
  if (!post) notFound();
  const t = await getTranslations('admin.posts');
  const te = await getTranslations('admin.errors');
  const tc = await getTranslations('messages.categories');
  const staffName = await getStaffNames();
  const { done } = await searchParams;
  const doneKey = typeof done === 'string' && t.has(`done.${done}` as never) ? done : null;
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));
  const description = post.kind === 'plan' ? post.plan.description : post.event.description;
  const finished = post.kind === 'event' && post.event.state === 'finished';
  const shown = post.status === 'live' || (post.status === 'over' && !finished);
  const reported = post.reports.length > 0;

  return (
    <>
      <Link className="link" href={listHref(post.status)}>
        {t('detail.back')}
      </Link>
      <AdminHead
        eyebrow={t('detail.eyebrow', { kind: t(`kind.${kind}`), name: post.ownerName })}
        title={post.title}
      >
        <PostStatusTag status={post.status} />
      </AdminHead>
      {doneKey && <DoneNote>{t(`done.${doneKey}` as 'done.restore')}</DoneNote>}
      <div className="case">
        <div className="col">
          <section className="card" aria-label={post.title}>
            <Facts post={post} />
            {description ? (
              <p>{description}</p>
            ) : (
              <p className="muted">{t('detail.noDescription')}</p>
            )}
            {post.kind === 'event' && (post.event.cardImage || post.event.bannerImage) && (
              <div className="post-pics">
                {(['cardImage', 'bannerImage'] as const).map((place) => {
                  const id = post.event[place];
                  return (
                    id && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={place}
                        src={`/api/event-pictures/${post.event.id}/${id}`}
                        alt={t(`detail.${place}`)}
                      />
                    )
                  );
                })}
              </div>
            )}
          </section>
          {reported && (
            <section className="card" aria-labelledby="reports-title">
              <h2 className="t2" id="reports-title">
                {t('detail.reports', { count: post.reports.length })}
              </h2>
              {post.reports.map((r) => (
                <div key={r.id} className="col-s" style={{ gap: 4 }}>
                  <span>
                    <Link className="link" href={`/admin/reports/${r.id}`}>
                      {r.reference}
                    </Link>{' '}
                    · {tc(r.category)}
                  </span>
                  {r.details && <p>“{r.details}”</p>}
                </div>
              ))}
            </section>
          )}
        </div>
        <aside className="col">
          {post.decision && (
            <section className="card" aria-labelledby="decision-title">
              <h2 className="t2" id="decision-title">
                {t(`status.${post.status}`)}
              </h2>
              <span className="muted">
                {post.decision.at
                  ? t('detail.byOn', {
                      name: staffName(post.decision.by),
                      date: day(post.decision.at),
                    })
                  : staffName(post.decision.by)}
              </span>
              {post.decision.reason && <p>“{post.decision.reason}”</p>}
            </section>
          )}
          {post.status !== 'rejected' && (
            <section className="card" aria-labelledby="decide-title">
              <h2 className="t2" id="decide-title">
                {t('decide.title')}
              </h2>
              {post.status === 'waiting' ? (
                <PostDecide kind={kind} id={id} seen={post.seen} />
              ) : post.status === 'takenDown' ? (
                post.restoreBlocked ? (
                  <p>{te(post.restoreBlocked)}</p>
                ) : (
                  <PostRestore kind={kind} id={id} />
                )
              ) : shown ? (
                <PostLive
                  kind={kind}
                  id={id}
                  reported={reported}
                  canHide={post.kind === 'plan' && post.plan.visibility !== 'link'}
                />
              ) : (
                <p className="muted">{t('detail.closed')}</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

export default function PostPage(props: PageProps<'/admin/posts/[kind]/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <PostContent {...props} />
    </Suspense>
  );
}
