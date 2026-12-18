import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { editsWaiting } from '@/lib/hosting-rules';
import { routes } from '@/lib/routes';
import { getHostListing } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';
import { PauseButton } from './HostActions';
import { DecisionAppeal } from '@/features/safety/DecisionAppeal';
import { getDecisionAppeal } from '@/server/services/reports';

/** Where a listing is in review: under review, changes needed, not approved, live. */
export async function ListingState({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const host = await getHostingMember();
  const listing = await getHostListing(host.id, id);
  if (!listing) notFound();
  const t = await getTranslations('hosting.state');
  const tl = await getTranslations('hosting.listings');
  const appeal =
    listing.state === 'rejected' ? await getDecisionAppeal(host.id, 'listing', listing.id) : null;

  let title: string;
  let body: React.ReactNode;
  switch (listing.state) {
    case 'underReview':
      title = t('underReviewTitle');
      body = (
        <section className="card">
          <span>
            <VerifiedBadge
              tier="pending"
              label={t('underReviewBadge')}
              detail={t('underReviewWhen')}
            />
          </span>
          <p>{t('underReviewBody')}</p>
        </section>
      );
      break;
    case 'changesNeeded':
      title = t('changesTitle', { count: listing.fixes?.length ?? 0 });
      body = (
        <section className="card">
          <ul className="facts" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
            {listing.fixes?.map((fix) => (
              <li key={fix} className="fact">
                <i>
                  <Icon name="flag" size={18} />
                </i>
                <span>{fix}</span>
              </li>
            ))}
          </ul>
          <div>
            <Link className="btn btn-teal" href={routes.hostingEdit(listing.id, 1)}>
              {t('fix')}
            </Link>
          </div>
        </section>
      );
      break;
    case 'rejected':
      title = t('rejectedTitle');
      body = (
        <section className="card">
          <p>
            <span className="strong">{t('reasonLabel')}</span> {listing.rejectionReason}
          </p>
          <p>{t('rejectedBody')}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.hostingEdit(listing.id, 1)}>
              {t('editListing')}
            </Link>
          </div>
          <DecisionAppeal appeal={appeal} kind="listing" id={listing.id} />
        </section>
      );
      break;
    case 'live':
    case 'paused':
      title = listing.state === 'live' ? t('liveTitle') : t('pausedTitle');
      body = (
        <section className="card">
          {listing.state === 'live' ? (
            <span>
              <VerifiedBadge label={t('liveBadge')} />
            </span>
          ) : (
            <p className="hint">{tl('pausedNote')}</p>
          )}
          <p>{t('liveBody')}</p>
          {editsWaiting(listing) ? (
            <Note icon="clock">{t('editsWaiting')}</Note>
          ) : listing.fixes?.length ? (
            <div className="col-s">
              <span className="strong">{t('editsFixes')}</span>
              <ul className="facts" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
                {listing.fixes.map((fix) => (
                  <li key={fix} className="fact">
                    <i>
                      <Icon name="flag" size={18} />
                    </i>
                    <span>{fix}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : listing.rejectionReason ? (
            <p>
              <span className="strong">{t('editsDeclined')}</span> {listing.rejectionReason}
            </p>
          ) : null}
          <div className="row">
            {!editsWaiting(listing) && (
              <Link className="btn btn-teal" href={routes.hostingEdit(listing.id, 1)}>
                {t('editListing')}
              </Link>
            )}
            <Link className="btn btn-line" href={routes.hosting}>
              {t('goToday')}
            </Link>
            {listing.listingId && (
              <Link className="btn btn-line" href={routes.listing(listing.listingId)}>
                {t('viewAsGuest')}
              </Link>
            )}
            <PauseButton
              hostListingId={listing.id}
              paused={listing.state === 'paused'}
              label={listing.state === 'paused' ? tl('resume') : tl('pause')}
            />
          </div>
        </section>
      );
      break;
    case 'draft':
      title = t('draftTitle');
      body = (
        <div>
          <Link
            className="btn btn-teal"
            href={routes.hostingEdit(listing.id, Math.min(listing.stepsDone + 1, 6))}
          >
            {tl('continue')}
          </Link>
        </div>
      );
      break;
  }

  return (
    <div className="col-l">
      <div className="narrow col">
        <Link className="quiet link" href={routes.hostingListings}>
          <Icon name="arrowLeft" size={16} />
          {tl('title')}
        </Link>
        <h1 className="d2">{title}</h1>
        <p className="muted">{listing.draft.title}</p>
        {body}
      </div>
    </div>
  );
}
