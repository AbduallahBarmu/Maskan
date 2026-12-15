import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/Badge';
import { routes } from '@/lib/routes';
import { addDays, isoDay } from '@/lib/stay-rules';
import { getCalendar } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';
import { CalendarGrid } from './CalendarGrid';
import { HostingHeader } from './HostingHeader';

const DAYS = 7;
const short = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const long = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function parseFrom(value: string | string[] | undefined, today: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : today;
}

export async function Calendar({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const now = new Date();
  const today = isoDay(now);
  const from = parseFrom((await searchParams).from, today);
  const t = await getTranslations('hosting.calendar');
  const host = await getHostingMember();
  const rows = await getCalendar(host.id, from, DAYS, now);
  const to = addDays(from, DAYS - 1);
  const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const date = addDays(from, i);
    return { date, label: short.format(at(date)), long: long.format(at(date)) };
  });

  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      <section className="card">
        <div className="between">
          <h2 className="t2">
            {t('range', { from: dayMonth.format(at(from)), to: dayMonth.format(at(to)) })}
          </h2>
          <div className="row" style={{ gap: 8 }}>
            <Link
              className="btn btn-line btn-sm"
              href={`${routes.hostingCalendar}?from=${addDays(from, -DAYS)}`}
            >
              {t('earlier')}
            </Link>
            <Link
              className="btn btn-line btn-sm"
              href={`${routes.hostingCalendar}?from=${addDays(from, DAYS)}`}
            >
              {t('later')}
            </Link>
          </div>
        </div>
        <span>
          <Badge tone="proposal">{t('proposal')}</Badge>
        </span>
        {rows.length === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <>
            <CalendarGrid rows={rows} days={days} today={today} />
            <p className="hint">{t('hint')}</p>
          </>
        )}
      </section>
    </div>
  );
}
