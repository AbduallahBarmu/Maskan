import { Suspense } from 'react';
import { connection } from 'next/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { FeatureList } from '@/components/FeatureList';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { SaveButton } from '@/features/listings/SaveButton';
import type { Locale } from '@/i18n/locales';
import { addMonths, formatDayMonth, forVisitor, listingCopy, priceParts } from '@/lib/listings';
import { formatAverage, replyTexts } from '@/lib/member-stats';
import { isoDay, nextFreeDates } from '@/lib/stay-rules';
import { withStats } from '@/server/services/host-stats';
import { getListing, isRemoved } from '@/server/services/listings';
import { getSavedIds } from '@/server/services/saved';
import { getViewer } from '@/server/services/session';
import { getTakenNights } from '@/server/services/stays';
import { routes } from '@/lib/routes';
import { BookingPanel } from './BookingPanel';
import { DateCalendar } from './DateCalendar';
import { PhotoCarousel } from './PhotoCarousel';
import { ShareButton } from './ShareButton';
import { BookBar, StayDates } from './StayDates';
import { ReviewsSection } from '@/features/reviews/ReviewsSection';

export interface ListingPageProps {
  params: Promise<{ id: string }>;
  locale: Locale;
}

/** Listing details. */
export async function ListingPage({ params, locale }: ListingPageProps) {
  const id = (await params).id;
  await connection();
  const found = await getListing(id);
  if (!found || (await isRemoved(id))) notFound();
  // A visitor without an account sees the room, area, price and rules, never the host's
  // face or who wrote the reviews (D-15).
  const viewer = await getViewer();
  const visitor = !viewer;
  // Nobody reports herself: her own listing has no report links.
  const own = viewer?.id === found.host.memberId;
  const now = new Date();
  const [[listing], taken, savedIds] = await Promise.all([
    withStats([visitor ? forVisitor(found) : found], now),
    getTakenNights(id, now),
    viewer ? getSavedIds(viewer.id) : ([] as string[]),
  ]);
  const stats = listing.stats!;

  const root = await getTranslations({ locale });
  const t = await getTranslations({ locale, namespace: 'listing' });
  const tc = await getTranslations({ locale, namespace: 'common' });
  const copy = listingCopy(listing, locale, root);
  const price = priceParts(listing.price, root);
  const host = listing.host;
  const hostName = host.names?.[locale] ?? host.firstName;
  const ctaLabel = listing.instantBook ? tc('bookNow') : tc('requestToBook');
  // The first two free months, so she never starts on nights someone else has.
  const today = isoDay(now);
  const start = listing.availableFrom > today ? listing.availableFrom : today;
  const initial = nextFreeDates({ checkIn: start, checkOut: addMonths(start, 2) }, taken);
  const replies = replyTexts(stats, root);

  return (
    <StayDates listingId={listing.id} start={start} taken={taken} initial={initial}>
      <SiteShell activeTab="stays" bottomBar={<BookBar price={price} label={ctaLabel} />}>
        <main className="wrap main tight lp">
          <div className="col" style={{ gap: 14 }}>
            <Link className="quiet link" href={routes.search}>
              <Icon name="arrowLeft" size={16} />
              {t('backToResults')}
            </Link>
            <div className="between lp-head">
              <div className="col-s" style={{ gap: 10 }}>
                <h1 className="h2">{copy.title}</h1>
                <ul className="keys">
                  <li>
                    <Icon name="pin" size={18} />
                    {t('areaLine', { area: copy.area })}
                  </li>
                  <li>
                    <Icon name="star" size={18} />
                    {stats.rating.average === null
                      ? tc('noReviews')
                      : t('rating', {
                          average: formatAverage(stats.rating.average),
                          count: stats.rating.count,
                        })}
                  </li>
                  {listing.trustedGuestsOnly && (
                    <li>
                      <Icon name="lock" size={18} />
                      {t('trustedGuestsOnly')}
                    </li>
                  )}
                </ul>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <SaveButton
                  withText
                  listingId={listing.id}
                  hostName={hostName}
                  saved={savedIds.includes(listing.id)}
                  signedIn={!visitor}
                />
                <ShareButton title={copy.title} />
              </div>
            </div>
          </div>

          <PhotoCarousel photos={copy.gallery} />

          <div className="split">
            <div className="col-l">
              <div className="banner">
                <Icon name="shield" size={28} />
                <div className="col-s">
                  <h2>{tc(`homeType.${listing.homeType}`)}</h2>
                  <p>{t(`homeTypeBanner.${listing.homeType}`)}</p>
                </div>
              </div>

              <section className="card">
                <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
                  <Avatar name={hostName} photo={host.photo} size="lg" verified />
                  <div className="col-s" style={{ flex: 1, minWidth: 200, gap: 4 }}>
                    <span className="meta">{t('yourHost')}</span>
                    <h2 className="h3">{hostName}</h2>
                    <span className="meta">{copy.hostSummary}</span>
                  </div>
                  <VerifiedBadge
                    tier={host.tier}
                    label={tc('verified')}
                    detail={tc('checked', {
                      date: formatDayMonth(host.checkedOn, locale, 'short'),
                    })}
                  />
                </div>
                {replies.length > 0 && (
                  <ul className="keys">
                    {replies.map((text) => (
                      <li key={text}>
                        <Icon name="chat" size={18} />
                        {text}
                      </li>
                    ))}
                  </ul>
                )}
                {copy.hostBio && <p className="meta">{copy.hostBio}</p>}
                {visitor ? (
                  <Note icon="lock" tone="teal">
                    {t('visitorHost', { name: hostName })}{' '}
                    <Link
                      className="link"
                      href={`${routes.signIn}?${new URLSearchParams({ next: routes.listing(listing.id) })}`}
                    >
                      {t('signInToSee')}
                    </Link>
                  </Note>
                ) : (
                  <div className="row" style={{ gap: 16 }}>
                    <Link className="btn btn-line btn-sm" href={routes.messages}>
                      <Icon name="chat" />
                      {t('ask', { name: hostName })}
                    </Link>
                    <Link className="link" href={routes.member(host.memberId)}>
                      {t('viewProfile')}
                    </Link>
                    {!own && (
                      <Link
                        className="quiet link"
                        href={routes.report({ kind: 'member', id: host.memberId })}
                      >
                        {t('reportHost')}
                      </Link>
                    )}
                  </div>
                )}
              </section>

              <div className="card lp-facts">
                <section>
                  <h2 className="h3">{t('theRoom')}</h2>
                  {copy.roomDescription && <p className="meta">{copy.roomDescription}</p>}
                  <FeatureList items={copy.room} />
                </section>
                {copy.nearby.length > 0 && (
                  <section>
                    <h2 className="h3">{t('prayerFoodNearby')}</h2>
                    <FeatureList items={copy.nearby} />
                  </section>
                )}
                {copy.rules.length > 0 && (
                  <section>
                    <h2 className="h3">{t('rules')}</h2>
                    <FeatureList items={copy.rules} />
                  </section>
                )}
              </div>

              <section className="card" id="dates" aria-labelledby="dates-heading">
                <h2 className="h3" id="dates-heading">
                  {t('whenFree')}
                </h2>
                <DateCalendar />
              </section>

              <div className="card lp-facts">
                <section>
                  <h2 className="h3">{t(`cancellationTitle.${listing.cancellation}`)}</h2>
                  <p className="meta">{t(`cancellationBody.${listing.cancellation}`)}</p>
                </section>
                <section>
                  <h2 className="h3">{t('whereYouWillBe')}</h2>
                  <p className="meta">{copy.mapCaption}</p>
                  <p className="lp-fact">
                    <Icon name="lock" size={20} />
                    {t('addressHidden', { name: hostName })}
                  </p>
                </section>
              </div>

              <Suspense fallback={<div className="skel" style={{ height: 120 }} />}>
                <ReviewsSection listingId={listing.id} headingLevel={2} anonymous={visitor} />
              </Suspense>

              {!own && (
                <div>
                  <Link
                    className="quiet link"
                    href={routes.report({ kind: 'listing', id: listing.id })}
                  >
                    <Icon name="flag" size={16} />
                    {tc('reportListing')}
                  </Link>
                </div>
              )}
            </div>

            <BookingPanel
              listing={{ price: listing.price, cancellation: listing.cancellation }}
              hostName={hostName}
              cta={ctaLabel}
              price={price}
              shortStayNote={copy.shortStayNote}
              guestsHint={copy.guestsHint}
            />
          </div>
        </main>
      </SiteShell>
    </StayDates>
  );
}
