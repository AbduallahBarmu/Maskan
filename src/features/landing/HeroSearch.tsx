import Form from 'next/form';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';

/** Where and when: submits to search results as query parameters. */
export function HeroSearch() {
  return (
    <Form className="searchbar" role="search" action={routes.search}>
      <div className="fld">
        <label htmlFor="city">Where to?</label>
        <input id="city" name="city" type="text" defaultValue="Istanbul" autoComplete="off" />
      </div>
      <div className="fld">
        <label htmlFor="in">Check in</label>
        <input id="in" name="in" type="date" />
      </div>
      <div className="fld">
        <label htmlFor="out">Check out</label>
        <input id="out" name="out" type="date" />
      </div>
      <button className="btn btn-teal" type="submit">
        <Icon name="search" />
        Search
      </button>
    </Form>
  );
}
