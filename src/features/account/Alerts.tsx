import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { formatDayMonth } from '@/lib/listings';
import { seeAlertAction, stopAlertAction } from '@/server/actions/alerts';
import { getAlerts } from '@/server/services/alerts';

/**
 * What she asked to be told about from an empty Stays or Events page, and what was added
 * since. Shown only when she asked for something.
 */
export async function Alerts({ memberId }: { memberId: string }) {
  await connection();
  const alerts = await getAlerts(memberId, new Date());
  if (alerts.length === 0) return null;
  const t = await getTranslations('account.alerts');

  return (
    <section className="card" aria-labelledby="alerts-title">
      <h2 className="h4" id="alerts-title">
        {t('title')}
      </h2>
      {alerts.map((alert) => {
        const what = alert.kind === 'stay' ? t('stayIn', { city: alert.city }) : t('anyEvent');
        return (
          <div key={`${alert.kind}-${alert.city}`} className="li">
            <span className="col-s" style={{ gap: 0 }}>
              <span className="b">{what}</span>
              <span className="small">
                {alert.added > 0
                  ? t(alert.kind === 'stay' ? 'newStays' : 'newEvents', { count: alert.added })
                  : t('nothingYet', { date: formatDayMonth(alert.createdAt.slice(0, 10)) })}
              </span>
            </span>
            <span className="row" style={{ gap: 8 }}>
              {alert.added > 0 && (
                <form action={seeAlertAction.bind(null, alert.kind, alert.city)}>
                  <button type="submit" className="btn btn-teal btn-sm">
                    {t('see')}
                  </button>
                </form>
              )}
              <form action={stopAlertAction.bind(null, alert.kind, alert.city)}>
                <button
                  type="submit"
                  className="btn btn-line btn-sm"
                  aria-label={`${t('stop')}: ${what}`}
                >
                  {t('stop')}
                </button>
              </form>
            </span>
          </div>
        );
      })}
    </section>
  );
}
