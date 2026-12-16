import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { groupStays } from '@/lib/stay-rules';
import { getStays } from '@/server/services/stays';
import { StaySlip } from './StaySlip';

/** "Your stays" on the member home: her next stay, or how to find a first one. */
export async function NextStay({ memberId }: { memberId: string }) {
  await connection();
  const now = new Date();
  const t = await getTranslations('memberHome');
  const ts = await getTranslations('stays');
  const { upcoming, past } = groupStays(await getStays(memberId, now));
  const next = upcoming[0];

  if (!next) {
    return (
      <>
        <p className="muted">{t('staysEmpty')}</p>
        <Link
          className="btn btn-line"
          href={past.length > 0 ? routes.myStays : routes.search}
          style={{ alignSelf: 'flex-start' }}
        >
          {past.length > 0 ? t('seeAll') : t('firstStay')}
        </Link>
      </>
    );
  }
  return (
    <>
      <StaySlip view={next} now={now} />
      <div className="row">
        <Link className="btn btn-teal" href={routes.stay(next.stay.id)}>
          {next.status === 'confirmed' ? ts('open.stay') : ts('open.request')}
        </Link>
        <Link className="btn btn-line" href={routes.myStays}>
          {t('seeAll')}
        </Link>
      </div>
    </>
  );
}
