import { getTranslations } from 'next-intl/server';

const points = ['verified', 'prayer', 'sisterhood'] as const;

/** The promises Maskan keeps, shown to everyone on the main page. */
export async function Covenant() {
  const t = await getTranslations('landing.covenant');
  return (
    <section className="covenant" aria-labelledby="covenant-title">
      <div className="wrap">
        <h2 className="h2" id="covenant-title">
          {t('title')}
        </h2>
        <ul>
          {points.map((point) => (
            <li key={point}>
              <h3>{t(`points.${point}.title`)}</h3>
              <p className="meta">{t(`points.${point}.body`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
