import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { PushLink } from '@/components/PushButton';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { threadIdForStay } from '@/server/services/messages';
import { hoursLeft, isoDay } from '@/lib/stay-rules';
import { getDashboard } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';
import { CreateListingButton } from './CreateListingButton';
import { HostingHeader } from './HostingHeader';

const weekday = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function nights(checkIn: string, checkOut: string) {
  return Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
}

/** The host's day: requests to answer and who arrives this week. */
export async function Today() {
  await connection();
  const now = new Date();
  const t = await getTranslations('hosting.today');
  const tc = await getTranslations('common');
  const host = await getHostingMember();
  const dash = await getDashboard(host.id, now);

  if (!dash.hasListings) {
    return (
      <div className="col-l">
        <div className="narrow card">
          <h1 className="t">{t('emptyTitle')}</h1>
          <p>{t('emptyBody')}</p>
          <div className="row">
            <CreateListingButton label={t('create')} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      <div className="g4">
        <div className="tray">
          <span className="t">{dash.arrivals.length}</span>
          <span className="cap">{t('arrivalsWeek', { count: dash.arrivals.length })}</span>
        </div>
        <div className="tray">
          <span className="t">{dash.needsAnswer.length}</span>
          <span className="cap">{t('waiting', { count: dash.needsAnswer.length })}</span>
        </div>
        <div className="tray">
          <span className="t">{dash.staysHosted}</span>
          <span className="cap">{t('hosted', { count: dash.staysHosted })}</span>
        </div>
        <div className="tray">
          <span className="t">
            {dash.replies.rate === null ? t('noRate') : t('rate', { rate: dash.replies.rate })}
          </span>
          <span className="cap">
            {t('rateLabel')}
            {dash.replies.speed && ` · ${t('speed', { speed: dash.replies.speed })}`}
          </span>
        </div>
      </div>
      <div className="g2">
        <section className="card" aria-labelledby="needs-answer">
          <h2 className="t2" id="needs-answer">
            {t('needsAnswer')}
          </h2>
          {dash.needsAnswer.length === 0 && <p className="muted">{t('nothingWaiting')}</p>}
          {dash.needsAnswer.map(({ stay, status, guest }) => (
            <div key={stay.id} className="li">
              <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                <Avatar name={guest.firstName} photo={guest.photo} verified />
                <div className="col-s" style={{ gap: 0 }}>
                  <span className="strong">{guest.firstName}</span>
                  <span className="muted">
                    {stay.heldForReport
                      ? t('heldLine')
                      : status === 'question'
                        ? t('questionLine', { hours: hoursLeft(stay, now) })
                        : t('requestLine', {
                            dates: tc('dateRange', {
                              from: formatDayMonth(stay.checkIn),
                              to: formatDayMonth(stay.checkOut),
                            }),
                            hours: hoursLeft(stay, now),
                          })}
                  </span>
                </div>
              </div>
              <Link
                className="btn btn-teal"
                href={routes.hostingStay(stay.id)}
                aria-label={`${t('openRequest')}: ${guest.firstName}`}
              >
                {t('openRequest')}
              </Link>
            </div>
          ))}
        </section>
        <section className="card" aria-labelledby="arrivals">
          <h2 className="t2" id="arrivals">
            {t('arrivals')}
          </h2>
          {dash.arrivals.length === 0 && <p className="muted">{t('noArrivals')}</p>}
          {dash.arrivals.map(({ stay, guest }) => (
            <div key={stay.id} className="li">
              <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                <Avatar name={guest.firstName} photo={guest.photo} verified />
                <div className="col-s" style={{ gap: 0 }}>
                  <span className="strong">{guest.firstName}</span>
                  <span className="muted">
                    {t('arrivalLine', {
                      date:
                        stay.checkIn === isoDay(now)
                          ? tc('today')
                          : weekday.format(new Date(`${stay.checkIn}T00:00:00Z`)),
                      nights: nights(stay.checkIn, stay.checkOut),
                    })}
                  </span>
                </div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Link className="btn btn-line" href={routes.thread(threadIdForStay(stay))}>
                  {t('message')}
                </Link>
                <PushLink
                  small
                  color="red"
                  href={routes.hostingStay(stay.id)}
                  label={t('cancelStay')}
                  ariaLabel={`${t('cancelStay')}: ${guest.firstName}`}
                />
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export async function TodaySkeleton() {
  const t = await getTranslations('hosting.today');
  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      <div className="card" role="status">
        <span className="muted">{t('loading')}</span>
        <div className="skel" />
        <div className="skel" style={{ width: '65%' }} />
      </div>
    </div>
  );
}
