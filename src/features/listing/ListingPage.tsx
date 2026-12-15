import Link from 'next/link';
import { notFound } from 'next/navigation';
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
import { arabicNames, listingCopyByLocale } from '@/i18n/listing';
import { addMonths, formatDayMonth, getListing, listingCopy, priceParts } from '@/lib/listings';
import { arabicListingHref, routes } from '@/lib/routes';
import type { Locale } from '@/types/listing';
import { BookingPanel } from './BookingPanel';

export interface ListingPageProps {
  params: Promise<{ id: string }>;
  locale: Locale;
}

/** Listing details in English or Arabic (right to left). */
export async function ListingPage({ params, locale }: ListingPageProps) {
  const listing = await getListing((await params).id);
  if (!listing) notFound();

  const t = listingCopyByLocale[locale];
  const copy = listingCopy(listing, locale);
  const price = priceParts(listing.price, locale);
  const host = listing.host;
  const hostName =
    locale === 'ar' ? (arabicNames[host.firstName] ?? host.firstName) : host.firstName;
  const languageLink =
    locale === 'ar'
      ? { href: routes.listing(listing.id), label: 'English', lang: 'en' as const }
      : { href: arabicListingHref(listing), label: 'العربية', lang: 'ar' as const };
  const checkIn = listing.availableFrom;
  const checkOut = addMonths(listing.availableFrom, 2);
  const [mainPhoto, ...sidePhotos] = copy.gallery;

  return (
    <SiteShell
      variant="member"
      locale={locale}
      activeTab="stays"
      languageLink={languageLink}
      bottomBar={
        <div className="bookbar">
          <div className="col-s" style={{ gap: 0 }}>
            <span className="price">
              {price.amount} <small>{price.unit}</small>
            </span>
            <span className="small">{t.paidToHost}</span>
          </div>
          <Link
            className="btn btn-teal"
            href={`${routes.request(listing.id)}?${new URLSearchParams({ in: checkIn, out: checkOut })}`}
          >
            {listing.instantBook ? t.bookNow : t.requestToBook}
          </Link>
        </div>
      }
    >
      <main className="wrap main tight">
        <div className="col" style={{ gap: 14 }}>
          <Link className="quiet link" href={routes.search}>
            <Icon name={locale === 'ar' ? 'arrowRight' : 'arrowLeft'} size={16} />
            {t.backToResults}
          </Link>
          <div className="between" style={{ alignItems: 'flex-end' }}>
            <div className="col-s" style={{ gap: 8 }}>
              <span className="eyebrow">
                {copy.area} · {t.approximateArea}
              </span>
              <h1 className="h2">{copy.title}</h1>
              <div className="row" style={{ gap: 8 }}>
                <HomeTypeTag homeType={listing.homeType} labels={t.homeType} />
                <span className="tag">{t.ratingSlot}</span>
              </div>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="btn btn-line btn-sm">
                <Icon name="heart" />
                {t.save}
              </button>
              <button type="button" className="btn btn-ghost btn-sm">
                {t.share}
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
                {t.showAllPhotos(copy.gallery.length)}
              </button>
            </span>
          )}
        </div>

        <div className="split">
          <div className="col-l">
            <div className="banner">
              <Icon name="shield" size={28} />
              <div className="col-s">
                <h3>{t.homeType[listing.homeType]}</h3>
                <p>{t.homeTypeBanner[listing.homeType]}</p>
              </div>
            </div>

            <section className="card">
              <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
                <Avatar name={hostName} photo={host.photo} size="lg" verified />
                <div className="col-s" style={{ flex: 1, minWidth: 200, gap: 4 }}>
                  <span className="eyebrow gold">{t.yourHost}</span>
                  <h2 className="h3">{hostName}</h2>
                  <span className="meta">{copy.hostSummary}</span>
                </div>
                <VerifiedBadge
                  tier={host.tier}
                  label={t.verified}
                  detail={t.checked(
                    formatDayMonth(host.checkedOn, locale, locale === 'ar' ? 'long' : 'short'),
                  )}
                />
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="tag tag-teal">{t.tierVerified}</span>
                <span className="tag">{t.responseRate}</span>
                <span className="tag">{t.repliesIn}</span>
              </div>
              {copy.hostBio && <p className="meta">{copy.hostBio}</p>}
              <div className="row" style={{ gap: 4 }}>
                <Link className="btn btn-line btn-sm" href={routes.messages}>
                  <Icon name="chat" />
                  {t.ask(hostName)}
                </Link>
                <Link className="link" href={routes.account}>
                  {t.viewProfile}
                </Link>
                <Link className="quiet link" href={routes.report}>
                  {t.reportHost}
                </Link>
              </div>
            </section>

            <section className="col">
              <h2 className="h3">{t.theRoom}</h2>
              {copy.roomDescription && <p className="meta">{copy.roomDescription}</p>}
              <FeatureList items={copy.room} />
            </section>

            {copy.nearby.length > 0 && (
              <section className="sec">
                <h2 className="h3">{t.prayerFoodNearby}</h2>
                <FeatureList items={copy.nearby} tone="gold" />
              </section>
            )}

            {copy.rules.length > 0 && (
              <section className="sec">
                <h2 className="h3">{t.rules}</h2>
                <FeatureList items={copy.rules} />
              </section>
            )}

            <section className="sec">
              <h2 className="h3">
                {t.freeFrom(formatDayMonth(listing.availableFrom, locale, 'long'))}
              </h2>
              <AvailabilityCalendar
                availableFrom={listing.availableFrom}
                weekdays={t.weekdays}
                label={t.calendarLabel}
              />
              <span className="small">{t.calendarHint}</span>
            </section>

            <section className="sec">
              <div className="row">
                <h2 className="h3">{t.cancellationTitle[listing.cancellation]}</h2>
                <span className="tag tag-prop">{t.proposedDefinition}</span>
              </div>
              <p className="meta">{t.cancellationBody[listing.cancellation]}</p>
            </section>

            <section className="sec">
              <div className="between">
                <h2 className="h3">{t.reviews}</h2>
                <span className="meta">{t.reviewsSummary}</span>
              </div>
              <article className="card soft">
                <div className="row">
                  <Avatar name="G" size="sm" />
                  <span className="b">{t.guestSlot}</span>
                  <span className="small">{t.stayedSlot}</span>
                </div>
                <p className="meta">{t.reviewSlot}</p>
                <Link className="quiet link" href={routes.report}>
                  {t.reportReview}
                </Link>
              </article>
            </section>

            <section className="sec">
              <h2 className="h3">{t.whereYouWillBe}</h2>
              <AreaMap />
              <p className="meta">{copy.mapCaption}</p>
              <Note icon="lock" tone="teal">
                {t.addressHidden(hostName)}
              </Note>
            </section>

            <div>
              <Link className="quiet link" href={routes.report}>
                <Icon name="flag" size={16} />
                {t.reportListing}
              </Link>
            </div>
          </div>

          <BookingPanel
            listing={listing}
            labels={{
              checkIn: t.checkIn,
              checkOut: t.checkOut,
              guests: t.guests,
              oneGuest: t.oneGuest,
              cta: listing.instantBook ? t.bookNow : t.requestToBook,
              hostHasDay: t.hostHasDay(hostName),
              payDirect: t.payDirect,
              cancellationNote: t.cancellationNote[listing.cancellation],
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
