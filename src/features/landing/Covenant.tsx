import { getTranslations } from 'next-intl/server';
import { Icon, type IconName } from '@/components/Icon';

const points = [
  { id: 'verified', icon: 'shield' },
  { id: 'prayer', icon: 'mosque' },
  { id: 'sisterhood', icon: 'users' },
] as const satisfies ReadonlyArray<{ id: string; icon: IconName }>;

/** The promises Maskan keeps, shown to everyone at the foot of the main page. */
export async function Covenant() {
  const t = await getTranslations('landing.covenant');
  return (
    <section className="col covenant" style={{ gap: 48 }} aria-labelledby="covenant-title">
      <div className="col center" style={{ gap: 12 }}>
        <span className="eyebrow">{t('eyebrow')}</span>
        <h2 className="h2" id="covenant-title">
          {t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        </h2>
      </div>
      <div className="g3">
        {points.map((point) => (
          <div key={point.id} className="col" style={{ gap: 16 }}>
            <span className="icon-tile" aria-hidden="true">
              <Icon name={point.icon} size={22} />
            </span>
            <h3 className="h4">{t(`points.${point.id}.title`)}</h3>
            <p className="meta">{t(`points.${point.id}.body`)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
