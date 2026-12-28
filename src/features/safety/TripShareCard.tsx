import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { getShareState } from '@/server/services/safety';
import type { TripShare } from '@/types/safety';
import { TripShareControls } from './TripShareControls';

/** On her stay and plan pages: share the trip with a link she sends herself, or stop. */
export async function TripShareCard({
  memberId,
  kind,
  subjectId,
  now,
}: {
  memberId: string;
  kind: TripShare['kind'];
  subjectId: string;
  now: Date;
}) {
  const state = await getShareState(memberId, kind, subjectId, now);
  if (!state.canShare) return null;
  const t = await getTranslations('safety.share');
  return (
    <section className="card" aria-labelledby={`share-${subjectId}`}>
      <h2 className="t2" id={`share-${subjectId}`}>
        {t('title')}
      </h2>
      <p>{state.share ? t('on') : t('off')}</p>
      <TripShareControls
        kind={kind}
        subjectId={subjectId}
        link={state.share ? routes.tripShare(state.share.token) : null}
      />
    </section>
  );
}
