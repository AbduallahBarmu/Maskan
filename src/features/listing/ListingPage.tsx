import { Suspense } from 'react';
import { connection } from 'next/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { FeatureList } from '@/components/FeatureList';
import { HomeTypeTag } from '@/components/HomeTypeTag';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { Photo } from '@/components/Photo';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { AreaMap } from '@/features/listings/AreaMap';
import { AvailabilityCalendar } from '@/features/listings/AvailabilityCalendar';
import type { Locale } from '@/i18n/locales';
import { addMonths, formatDayMonth, forVisitor, listingCopy, priceParts } from '@/lib/listings';
import { ratingText, replyTexts } from '@/lib/member-stats';
import { withStats } from '@/server/services/host-stats';
import { getListing, isRemoved } from '@/server/services/listings';
import { getViewer } from '@/server/services/session';
import { routes } from '@/lib/routes';
import { BookingPanel } from './BookingPanel';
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
  const [listing] = await withStats([visitor ? forVisitor(found) : found], new Date());
  const stats = listing.stats!;

  const root = await getTranslations({ locale });
  const t = await getTranslations({ locale, namespace: 'listing' });
  const tc = await getTranslations({ locale, namespace: 'common' });
  const copy = listingCopy(listing, locale, root);
  const price = priceParts(listing.price, root);
  const host = listing.host;
  const hostName = host.names?.[locale] ?? host.firstName;
  const ctaLabel = listing.instantBook ? tc('bookNow') : tc('requestToBook');
  const weekdays = (['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const).map((day) =>
    t(`weekdays.${day}`),
  );
  const checkIn = listing.availableFrom;
  const checkOut = addMonths(listing.availableFrom, 2);
  const [mainPhoto, ...sidePhotos] = copy.gallery;

  return (
    <SiteShell
      activeTab="stays"
      bottomBar={
        <div className="bookbar">
          <div className="col-s" style={{ gap: 0 }}>
            <span className="price">
              {price.amount} <small>{price.unit}</small>
            </span>
            <span className="small">{t('paidToHost')}</span>
          </div>
          <Link
            className="btn btn-teal"
            href={`${routes.request(listing.id)}?${new URLSearchParams({ in: checkIn, out: checkOut })}`}
          >
            {ctaLabel}
          </Link>
        </div>
      }
    >
      <main className="wrap main tight">
        <div className="col" style={{ gap: 14 }}>
          <Link className="quiet link" href={routes.search}>
            <Icon name="arrowLeft" size={16} />
            {t('backToResults')}
          </Link>
          <div className="between" style={{ alignItems: 'flex-end' }}>
            <div className="col-s" style={{ gap: 8 }}>
              <span className="eyebrow">
                {copy.area} · {t('approximateArea')}
              </span>
              <h1 className="h2">{copy.title}</h1>
              <div className="row" style={{ gap: 8 }}>
                <HomeTypeTag label={tc(`homeType.${listing.homeType}`)} />
                <span className="tag">{ratingText(stats.rating, root)}</span>
                {listing.trustedGuestsOnly && (
                  <span className="tag tag-gold">{t('trustedGuestsOnly')}</span>
                )}
              </div>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="btn btn-line btn-sm">
                <Icon name="heart" />
                {t('save')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm">
                {t('share')}
              </button>
            </div>
          </div>
        </div>

        <div className="gallery" style={{ position: 'relative' }}>
          <Photo
            src={mainPhoto.src}
            alt={mainPhoto.alt}
            sizes="(max-width: 639px) 100vw, 66vw"
            eager
          />
          {sidePhotos.slice(0, 2).map((photo) => (
            <Photo
              key={photo.src}
              src={photo.src}
              alt={photo.alt}
              sizes="(max-width: 639px) 50vw, 33vw"
            />
          ))}
          {copy.gallery.length > 3 && (
            <span className="more">
              <button type="button" className="btn btn-line btn-sm">
                {t('showAllPhotos', { count: copy.gallery.length })}
              </button>
            </span>
          )}
        </div>

        <div className="split">
          <div className="col-l">
            <div className="banner">
              <Icon name="shield" size={28} />
              <div className="col-s">
                <h3>{tc(`homeType.${listing.homeType}`)}</h3>
                <p>{t(`homeTypeBanner.${listing.homeType}`)}</p>
              </div>
            </div>

            <section className="card">
              <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
                <Avatar name={hostName} photo={host.photo} size="lg" verified />
                <div className="col-s" style={{ flex: 1, minWidth: 200, gap: 4 }}>
                  <span className="eyebrow gold">{t('yourHost')}</span>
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
              <div className="row" style={{ gap: 8 }}>
                <span className="tag tag-teal">{t('tierVerified')}</span>
                {replyTexts(stats, root).map((text) => (
                  <span key={text} className="tag">
                    {text}
                  </span>
                ))}
              </div>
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
                <div className="row" style={{ gap: 4 }}>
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

            <section className="col">
              <h2 className="h3">{t('theRoom')}</h2>
              {copy.roomDescription && <p className="meta">{copy.roomDescription}</p>}
              <FeatureList items={copy.room} />
            </section>

            {copy.nearby.length > 0 && (
              <section className="sec">
                <h2 className="h3">{t('prayerFoodNearby')}</h2>
                <FeatureList items={copy.nearby} tone="gold" />
              </section>
            )}

            {copy.rules.length > 0 && (
              <section className="sec">
                <h2 className="h3">{t('rules')}</h2>
                <FeatureList items={copy.rules} />
              </section>
            )}

            <section className="sec">
              <h2 className="h3">
                {t('freeFrom', { date: formatDayMonth(listing.availableFrom, locale, 'long') })}
              </h2>
              <AvailabilityCalendar
                availableFrom={listing.availableFrom}
                weekdays={weekdays}
                label={t('calendarLabel')}
              />
              <span className="small">{t('calendarHint')}</span>
            </section>

            <section className="sec">
              <h2 className="h3">{t(`cancellationTitle.${listing.cancellation}`)}</h2>
              <p className="meta">{t(`cancellationBody.${listing.cancellation}`)}</p>
            </section>

            <section className="sec">
              <Suspense fallback={<div className="skel" style={{ height: 120 }} />}>
                <ReviewsSection listingId={listing.id} headingLevel={2} anonymous={visitor} />
              </Suspense>
            </section>

            <section className="sec">
              <h2 className="h3">{t('whereYouWillBe')}</h2>
              <AreaMap />
              <p className="meta">{copy.mapCaption}</p>
              <Note icon="lock" tone="teal">
                {t('addressHidden', { name: hostName })}
              </Note>
            </section>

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
            listing={listing}
            labels={{
              checkIn: tc('checkIn'),
              checkOut: tc('checkOut'),
              guests: tc('guests'),
              oneGuest: t('oneGuest'),
              cta: ctaLabel,
              hostHasDay: t('hostHasDay', { name: hostName }),
              payDirect: tc('payDirect'),
              cancellationNote: t(`cancellationNote.${listing.cancellation}`),
            }}
            price={price}
            shortStayNote={copy.shortStayNote}
            guestsHint={copy.guestsHint}
            defaultCheckIn={checkIn}
            defaultCheckOut={checkOut}
          />
        </div>
      </main>
    </SiteShell>
  );
}
