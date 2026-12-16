import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { getShareState } from '@/server/services/safety';
import type { TripShare } from '@/types/safety';
import { TripShareControls } from './TripShareControls';

/** On her stay and plan pages: share the trip with her trusted contacts, or stop. */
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
  const names = state.contacts.map((c) => c.name).join(', ');
  return (
    <section className="card" aria-labelledby={`share-${subjectId}`}>
      <h2 className="t2" id={`share-${subjectId}`}>
        {t('title')}
      </h2>
      {state.contacts.length === 0 ? (
        <>
          <p>{t('noContacts')}</p>
          <div>
            <Link className="btn btn-line" href={routes.accountContacts}>
              {t('addContacts')}
            </Link>
          </div>
        </>
      ) : (
        <>
          <p>{state.share ? t('on', { names }) : t('off')}</p>
          <TripShareControls
            kind={kind}
            subjectId={subjectId}
            link={state.share ? routes.tripShare(state.share.token) : null}
          />
          <Link className="link" href={routes.accountContacts}>
            {t('manage')}
          </Link>
        </>
      )}
    </section>
  );
}
