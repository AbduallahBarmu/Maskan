import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import { standingOf } from '@/server/services/reports';
import type { Member } from '@/types/member';

/** On Home and Account while her account is held or closed. */
export async function StandingBanner({ member }: { member: Member }) {
  const standing = standingOf(member);
  if (standing === 'active') return null;
  const t = await getTranslations('report.standing');
  return (
    <section className="card" role="status">
      <p className="strong">{standing === 'onHold' ? t('banner') : t('bannerClosed')}</p>
      <div>
        <Link className="btn btn-line btn-sm" href={routes.accountStanding}>
          {t('bannerLink')}
        </Link>
      </div>
    </section>
  );
}

/** In place of a form an owner turned off for her role. What she has goes on. */
export async function TurnedOffNotice() {
  const t = await getTranslations('report.standing');
  return (
    <section className="card" role="status">
      <p className="strong">{t('turnedOff')}</p>
      <p>{t('turnedOffBody')}</p>
    </section>
  );
}

/** In place of a form she cannot use while held: book, host, message, post, join. */
export async function HeldNotice() {
  const t = await getTranslations('report.standing');
  return (
    <section className="card" role="status">
      <p className="strong">{t('blocked')}</p>
      <div>
        <Link className="btn btn-line btn-sm" href={routes.accountStanding}>
          {t('bannerLink')}
        </Link>
      </div>
    </section>
  );
}
