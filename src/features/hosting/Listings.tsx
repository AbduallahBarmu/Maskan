import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { canRequestToBook } from '@/lib/booking-rules';
import { LISTING_STEPS } from '@/lib/hosting-rules';
import { routes } from '@/lib/routes';
import { getHostListings } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';
import type { HostListing } from '@/types/hosting';
import { CreateListingButton } from './CreateListingButton';
import { draftPrice } from './draft-price';
import { PauseButton, RemoveListing } from './HostActions';
import { HostingHeader } from './HostingHeader';

export async function Listings() {
  await connection();
  const t = await getTranslations('hosting.listings');
  const root = await getTranslations();
  const host = await getHostingMember();
  const listings = await getHostListings(host.id);
  const verified = canRequestToBook(host);

  function stateLine(l: HostListing) {
    switch (l.state) {
      case 'draft':
        return t('states.draft', { done: l.stepsDone, total: LISTING_STEPS });
      case 'live':
        return t('states.live', { price: draftPrice(l.draft, root) });
      default:
        return t(`states.${l.state}`);
    }
  }

  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      {listings.map((l) => (
        <section
          key={l.id}
          className="card"
          aria-label={l.draft.title || t('states.draft', { done: 0, total: 6 })}
        >
          <div className="between">
            <div className="col-s" style={{ gap: 4 }}>
              <h2 className="h4">{l.draft.title || '—'}</h2>
              <span
                className={l.state === 'live' ? 'tag tag-teal' : 'tag'}
                style={{ alignSelf: 'flex-start' }}
              >
                {stateLine(l)}
              </span>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {l.state === 'draft' ? (
                <Link
                  className="btn btn-teal"
                  href={routes.hostingEdit(l.id, Math.min(l.stepsDone + 1, LISTING_STEPS))}
                >
                  {t('continue')}
                </Link>
              ) : (
                <Link className="btn btn-line" href={routes.hostingListing(l.id)}>
                  {t('open')}
                </Link>
              )}
              {l.state === 'live' && (
                <PauseButton hostListingId={l.id} paused={false} label={t('pause')} />
              )}
              {l.state === 'paused' && (
                <PauseButton hostListingId={l.id} paused label={t('resume')} />
              )}
            </div>
          </div>
          {l.state === 'paused' && <p className="hint">{t('pausedNote')}</p>}
          {l.state !== 'underReview' && <RemoveListing hostListingId={l.id} />}
        </section>
      ))}
      {verified ? (
        <div>
          <CreateListingButton label={t('create')} />
        </div>
      ) : (
        <div className="card">
          <p>{t('notVerified')}</p>
          <div>
            <Link className="btn btn-teal" href={routes.verify(routes.hostingListings)}>
              {t('verify')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
