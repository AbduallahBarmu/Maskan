import Form from 'next/form';
import { useTranslations } from 'next-intl';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';

/** Where and when: submits to search results as query parameters. */
export function HeroSearch() {
  const t = useTranslations();
  return (
    <Form className="searchbar" role="search" action={routes.search}>
      <div className="fld">
        <label htmlFor="city">{t('landing.search.where')}</label>
        <input id="city" name="city" type="text" defaultValue="Istanbul" autoComplete="off" />
      </div>
      <div className="fld">
        <label htmlFor="in">{t('common.checkIn')}</label>
        <input id="in" name="in" type="date" />
      </div>
      <div className="fld">
        <label htmlFor="out">{t('common.checkOut')}</label>
        <input id="out" name="out" type="date" />
      </div>
      <button className="btn btn-teal" type="submit">
        <Icon name="search" />
        {t('landing.search.submit')}
      </button>
    </Form>
  );
}
