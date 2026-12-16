import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Note } from '@/components/Note';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { ReportForm } from '@/features/safety/ReportForm';
import { routes } from '@/lib/routes';
import { describeTarget } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';
import type { ReportTarget, ReportTargetKind } from '@/types/report';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('report');
  return { title: t('metadata') };
}

const kinds: ReportTargetKind[] = ['member', 'listing', 'plan', 'event', 'message', 'review'];

/** Where to find each kind of thing, to press Report on it. */
const findIt: Record<ReportTargetKind, string> = {
  member: routes.messages,
  listing: routes.search,
  plan: routes.plans,
  event: routes.events,
  message: routes.messages,
  review: routes.accountReviews,
  general: routes.report({ kind: 'general' }),
};

/** Where Back goes from the form: the thing she was looking at. */
function backFor(target: ReportTarget): string {
  switch (target.kind) {
    case 'member':
      return routes.member(target.memberId);
    case 'listing':
      return routes.listing(target.listingId);
    case 'plan':
      return routes.plan(target.planId);
    case 'event':
      return routes.event(target.eventId);
    case 'message':
      return routes.thread(target.threadId);
    case 'review':
      return routes.accountReviews;
    case 'general':
      return routes.memberHome;
  }
}

/** A target from the link's ?kind=&id=. Messages are reported from the chat itself. */
function targetFrom(kind: string | undefined, id: string | undefined): ReportTarget | null {
  if (kind === 'general') return { kind: 'general' };
  if (!id) return null;
  switch (kind) {
    case 'member':
      return { kind, memberId: id };
    case 'listing':
      return { kind, listingId: id };
    case 'plan':
      return { kind, planId: id };
    case 'event':
      return { kind, eventId: id };
    case 'review':
      return { kind, reviewId: id };
    default:
      return null;
  }
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Report({ searchParams }: PageProps<'/report'>) {
  const params = await searchParams;
  const member = await getCurrentMember();
  const t = await getTranslations('report');
  const target = targetFrom(one(params.kind), one(params.id));
  const summary = target ? await describeTarget(target, member.id) : null;

  return (
    <SiteShell>
      <main className="wrap main tight">
        <div className="narrow col">
          {target && summary ? (
            <>
              <h1 className="d2">{t(`title.${target.kind}`, { label: summary.label })}</h1>
              <Note icon="shield">{t('danger')}</Note>
              {summary.label && target.kind !== 'member' && (
                <p className="muted">{t('about', { label: summary.label })}</p>
              )}
              <ReportForm target={target} backHref={backFor(target)} />
            </>
          ) : (
            <>
              <h1 className="d2">{t('chooseTitle')}</h1>
              <Note icon="shield">{t('danger')}</Note>
              {target && <p className="err">{t('notFound')}</p>}
              <p>{t('chooseBody')}</p>
              {[...kinds, 'general' as const].map((kind) => (
                <section key={kind} className="card li">
                  <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 200 }}>
                    <span className="strong">{t(`kinds.${kind}.title`)}</span>
                    <span className="muted">{t(`kinds.${kind}.how`)}</span>
                  </div>
                  <Link className="btn btn-line btn-sm" href={findIt[kind]}>
                    {t(`kinds.${kind}.go`)}
                  </Link>
                </section>
              ))}
              <Link className="link" href={routes.myReports}>
                {t('myReports')}
              </Link>
            </>
          )}
        </div>
      </main>
    </SiteShell>
  );
}

export default function ReportPage(props: PageProps<'/report'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Report {...props} />
    </Suspense>
  );
}
