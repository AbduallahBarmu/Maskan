import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';

/** For visitors, in place of an action only members can take. Comes back here after. */
export async function SignInPrompt({ title, next }: { title: string; next: string }) {
  const t = await getTranslations('shell.signInPrompt');
  return (
    <>
      <h2 className="t2">{title}</h2>
      <p>{t('body')}</p>
      <div className="row">
        <Link className="btn btn-teal" href={`${routes.signIn}?${new URLSearchParams({ next })}`}>
          {t('signIn')}
        </Link>
        <Link className="btn btn-line" href={routes.join}>
          {t('join')}
        </Link>
      </div>
    </>
  );
}
