import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { canRequestToBook } from '@/lib/booking-rules';
import type { PlanFilters } from '@/lib/plan-rules';
import { routes } from '@/lib/routes';
import { getPlans, type PlanView } from '@/server/services/plans';
import { maySeeProfilePhotos } from '@/server/services/profile-photos';
import { getMemberViewer } from '@/server/services/session';
import type { PlanPurpose } from '@/types/plan';
import { PlanCard, PlanCardSkeleton } from './PlanCard';
import { PurposeMenu } from './PurposeMenu';

export const purposes: PlanPurpose[] = [
  'tourism',
  'umrah',
  'ziyarah',
  'study',
  'relocation',
  'family',
  'other',
];

type Search = Record<string, string | string[] | undefined>;

function read(search: Search): PlanFilters {
  const one = (k: string) => {
    const v = search[k];
    return (Array.isArray(v) ? v[0] : v)?.slice(0, 60) || undefined;
  };
  const purpose = one('purpose');
  return {
    from: one('from'),
    to: one('to'),
    after: one('after')?.match(/^\d{4}-\d{2}-\d{2}$/) ? one('after') : undefined,
    purpose: purposes.includes(purpose as PlanPurpose) ? purpose : undefined,
  };
}

/** The feed, her own plans first, and a filter form that works without JavaScript. */
export async function PlansFeed({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const now = new Date();
  const filters = read(await searchParams);
  const t = await getTranslations('plans');
  const viewer = await getMemberViewer();
  const feed = await getPlans(viewer?.id ?? '', filters, now);
  const verified = viewer !== null && canRequestToBook(viewer);
  const filtered = Object.values(filters).some(Boolean);
  // Every plan shows, hers too, so she sees what others see. Hers come first: the ones
  // she posted, then the ones she is in or asked to join. Each group stays in date order.
  const rank = (v: PlanView) =>
    v.state === 'own' ? 0 : v.state === 'accepted' || v.state === 'requested' ? 1 : 2;
  const shown = [...feed].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="tfeed">
      <div className="between">
        <h1 className="d2">{t('title')}</h1>
        <div className="row">
          <Link className="btn btn-ghost" href={routes.events}>
            {t('events')}
          </Link>
          <Link className="btn btn-teal" href={routes.postPlan}>
            {t('post')}
          </Link>
        </div>
      </div>

      <form className="tsearch" role="search" aria-label={t('filters.label')} action={routes.plans}>
        <div className="ts-fld">
          <label htmlFor="pf-from">{t('filters.from')}</label>
          <input id="pf-from" name="from" defaultValue={filters.from} />
        </div>
        <div className="ts-fld">
          <label htmlFor="pf-to">{t('filters.to')}</label>
          <input id="pf-to" name="to" defaultValue={filters.to} />
        </div>
        <div className="ts-fld">
          <label htmlFor="pf-after">{t('filters.after')}</label>
          <input id="pf-after" name="after" type="date" defaultValue={filters.after} />
        </div>
        <div className="ts-fld">
          <PurposeMenu
            key={filters.purpose ?? ''}
            label={t('filters.purpose')}
            initial={filters.purpose ?? ''}
            options={[
              { value: '', label: t('filters.any') },
              ...purposes.map((p) => ({ value: p, label: t(`purposes.${p}`) })),
            ]}
          />
        </div>
        <div className="ts-go">
          <button type="submit" className="btn btn-teal btn-sm">
            {t('filters.search')}
          </button>
          {filtered && (
            <Link className="btn btn-ghost btn-sm" href={routes.plans}>
              {t('filters.clear')}
            </Link>
          )}
        </div>
      </form>

      {viewer && !verified && (
        <section className="tnote">
          <div>
            <h2>{t('gateTitle')}</h2>
            <p>{t('gateBody')}</p>
          </div>
          <Link className="btn btn-line btn-sm" href={routes.verify(routes.plans)}>
            {t('verify')}
          </Link>
        </section>
      )}

      {shown.length === 0 ? (
        <section className="tnote tempty">
          <h2 className="t2">{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <div>
            <Link className="btn btn-teal" href={routes.postPlan}>
              {t('post')}
            </Link>
          </div>
        </section>
      ) : (
        <div className="tickets">
          {shown.map((v) => (
            <PlanCard
              key={v.plan.id}
              view={v}
              showPhoto={v.state === 'own' || maySeeProfilePhotos(viewer)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export async function PlansSkeleton() {
  const t = await getTranslations('plans');
  return (
    <div className="tfeed">
      <div className="between" style={{ minHeight: 50 }}>
        <h1 className="d2">{t('title')}</h1>
      </div>
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <div className="tsearch" aria-hidden="true">
        <div className="skel" style={{ height: 44, gridColumn: '1 / -1' }} />
      </div>
      <div className="tickets">
        <PlanCardSkeleton />
        <PlanCardSkeleton />
        <PlanCardSkeleton />
      </div>
    </div>
  );
}
