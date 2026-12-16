import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { canRequestToBook } from '@/lib/booking-rules';
import type { PlanFilters } from '@/lib/plan-rules';
import { routes } from '@/lib/routes';
import { getMyPlans, getPlans, type PlanView } from '@/server/services/plans';
import { getCurrentMember } from '@/server/services/session';
import type { PlanPurpose } from '@/types/plan';
import { PlanCard } from './PlanCard';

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
  const member = await getCurrentMember();
  const [feed, mine] = await Promise.all([
    getPlans(member.id, filters, now),
    getMyPlans(member.id, now),
  ]);
  const verified = canRequestToBook(member);
  const filtered = Object.values(filters).some(Boolean);
  const mineIds = new Set(mine.map((v) => v.plan.id));
  // Unfiltered, her own plans and ones she is in show above, not again in the feed.
  // Filtered, they stay in the results with their tag.
  const others = filtered ? feed : feed.filter((v) => !mineIds.has(v.plan.id));
  const current = mine.filter((v) => v.state !== 'archived' && v.state !== 'cancelled');
  const role = (v: PlanView) =>
    v.state === 'own' ? t('roleOwn') : v.state === 'requested' ? t('roleRequested') : t('roleIn');

  return (
    <div className="col-l">
      <div className="between">
        <h1 className="d2">{t('title')}</h1>
        <div className="row">
          <Link className="btn btn-teal" href={routes.postPlan}>
            {t('post')}
          </Link>
          <Link className="btn btn-line" href={routes.events}>
            {t('events')}
          </Link>
        </div>
      </div>

      {!verified && (
        <section className="card">
          <h2 className="t2">{t('gateTitle')}</h2>
          <p>{t('gateBody')}</p>
          <div>
            <Link className="btn btn-teal" href={routes.verify(routes.plans)}>
              {t('verify')}
            </Link>
          </div>
        </section>
      )}

      <form className="card" role="search" aria-label={t('filters.label')} action={routes.plans}>
        <div className="g4" style={{ gap: 12 }}>
          <div className="fld">
            <label htmlFor="pf-from">{t('filters.from')}</label>
            <input id="pf-from" name="from" defaultValue={filters.from} />
          </div>
          <div className="fld">
            <label htmlFor="pf-to">{t('filters.to')}</label>
            <input id="pf-to" name="to" defaultValue={filters.to} />
          </div>
          <div className="fld">
            <label htmlFor="pf-after">{t('filters.after')}</label>
            <input id="pf-after" name="after" type="date" defaultValue={filters.after} />
          </div>
          <div className="fld">
            <label htmlFor="pf-purpose">{t('filters.purpose')}</label>
            <select id="pf-purpose" name="purpose" defaultValue={filters.purpose ?? ''}>
              <option value="">{t('filters.any')}</option>
              {purposes.map((p) => (
                <option key={p} value={p}>
                  {t(`purposes.${p}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row">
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

      {current.length > 0 && !filtered && (
        <section className="col" aria-labelledby="my-plans">
          <h2 className="t2" id="my-plans">
            {t('yours')}
          </h2>
          <div className="g2">
            {current.map((v) => (
              <PlanCard key={v.plan.id} view={v} roleLabel={role(v)} />
            ))}
          </div>
        </section>
      )}

      {others.length === 0 ? (
        <section className="card">
          <h2 className="t2">{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <div>
            <Link className="btn btn-teal" href={routes.postPlan}>
              {t('post')}
            </Link>
          </div>
        </section>
      ) : (
        <div className="g2">
          {others.map((v) => (
            <PlanCard
              key={v.plan.id}
              view={v}
              roleLabel={mineIds.has(v.plan.id) ? role(v) : undefined}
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
    <div className="col-l">
      <h1 className="d2">{t('title')}</h1>
      <div className="card" role="status">
        <span className="muted">{t('loading')}</span>
        <div className="skel" />
        <div className="skel" style={{ width: '65%' }} />
      </div>
    </div>
  );
}
