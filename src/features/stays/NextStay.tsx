import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { groupStays, isoDay } from '@/lib/stay-rules';
import { getStays } from '@/server/services/stays';
import type { Member } from '@/types/member';
import { StaySlip } from './StaySlip';

/** On Home: the stay she is in, or her next confirmed one. Nothing when there is none. */
export async function NextStay({ member }: { member: Pick<Member, 'id' | 'roles'> }) {
  if (!member.roles.includes('traveler')) return null;
  const now = new Date();
  const { upcoming } = groupStays(await getStays(member.id, now));
  const view = upcoming.find((v) => v.status === 'confirmed');
  if (!view) return null;
  const t = await getTranslations('stays');
  return (
    <section className="hm-stay" aria-labelledby="next-stay">
      <h2 className="h4" id="next-stay">
        {t(view.stay.checkIn <= isoDay(now) ? 'home.now' : 'home.next')}
      </h2>
      <StaySlip
        view={view}
        now={now}
        action={
          <div className="row">
            <Link className="btn btn-teal" href={routes.stay(view.stay.id)}>
              {t('open.stay')}
            </Link>
            <Link className="btn btn-ghost" href={routes.myStays}>
              {t('title')}
            </Link>
          </div>
        }
      />
    </section>
  );
}
