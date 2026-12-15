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
import { languageNames, type Locale } from '@/i18n/locales';
import { addMonths, formatDayMonth, listingCopy, priceParts } from '@/lib/listings';
import { getListing } from '@/server/services/listings';
import { arabicListingHref, routes } from '@/lib/routes';
import { BookingPanel } from './BookingPanel';

export interface ListingPageProps {
  params: Promise<{ id: string }>;
  locale: Locale;
}

/** Listing details in English or Arabic (right to left). */
export async function ListingPage({ params, locale }: ListingPageProps) {
  const listing = await getListing((await params).id);
  if (!listing) notFound();

  const root = await getTranslations({ locale });
  const t = await getTranslations({ locale, namespace: 'listing' });
  const tc = await getTranslations({ locale, namespace: 'common' });
  const copy = listingCopy(listing, locale, root);
  const price = priceParts(listing.price, root);
  const host = listing.host;
  const hostName = host.names?.[locale] ?? host.firstName;
  const languageLink =
    locale === 'ar'
      ? { href: routes.listing(listing.id), label: languageNames.en, lang: 'en' as const }
      : { href: arabicListingHref(listing), label: languageNames.ar, lang: 'ar' as const };
  const ctaLabel = listing.instantBook ? tc('bookNow') : tc('requestToBook');
  const weekdays = (['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const).map((day) =>
    t(`weekdays.${day}`),
  );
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
            <Icon name={locale === 'ar' ? 'arrowRight' : 'arrowLeft'} size={16} />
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
                <span className="tag">{tc('reviewsSlot')}</span>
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
                    date: formatDayMonth(
                      host.checkedOn,
                      locale,
                      locale === 'ar' ? 'long' : 'short',
                    ),
                  })}
                />
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="tag tag-teal">{t('tierVerified')}</span>
                <span className="tag">{t('responseRate')}</span>
                <span className="tag">{t('repliesIn')}</span>
              </div>
              {copy.hostBio && <p className="meta">{copy.hostBio}</p>}
              <div className="row" style={{ gap: 4 }}>
                <Link className="btn btn-line btn-sm" href={routes.messages}>
                  <Icon name="chat" />
                  {t('ask', { name: hostName })}
                </Link>
                <Link className="link" href={routes.member(host.memberId)}>
                  {t('viewProfile')}
                </Link>
                <Link className="quiet link" href={routes.report}>
                  {t('reportHost')}
                </Link>
              </div>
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
              <div className="row">
                <h2 className="h3">{t(`cancellationTitle.${listing.cancellation}`)}</h2>
                <span className="tag tag-prop">{t('proposedDefinition')}</span>
              </div>
              <p className="meta">{t(`cancellationBody.${listing.cancellation}`)}</p>
            </section>

            <section className="sec">
              <div className="between">
                <h2 className="h3">{t('reviews')}</h2>
                <span className="meta">{t('reviewsSummary')}</span>
              </div>
              <article className="card soft">
                <div className="row">
                  <Avatar name="G" size="sm" />
                  <span className="b">{t('guestSlot')}</span>
                  <span className="small">{t('stayedSlot')}</span>
                </div>
                <p className="meta">{t('reviewSlot')}</p>
                <Link className="quiet link" href={routes.report}>
                  {t('reportReview')}
                </Link>
              </article>
            </section>

            <section className="sec">
              <h2 className="h3">{t('whereYouWillBe')}</h2>
              <AreaMap />
              <p className="meta">{copy.mapCaption}</p>
              <Note icon="lock" tone="teal">
                {t('addressHidden', { name: hostName })}
              </Note>
            </section>

            <div>
              <Link className="quiet link" href={routes.report}>
                <Icon name="flag" size={16} />
                {tc('reportListing')}
              </Link>
            </div>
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
