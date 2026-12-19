import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Icon, type IconName } from '@/components/Icon';
import { routes } from '@/lib/routes';
import { signOutAction } from '@/server/actions/auth';

/** Her profile, privacy and safety settings, and sign out. */
export async function AccountLinks({ memberId }: { memberId: string }) {
  const t = await getTranslations('account');
  const links: {
    key: 'public' | 'edit' | 'tiers' | 'privacy' | 'contacts' | 'reviews' | 'reports';
    href: string;
    icon: IconName;
  }[] = [
    { key: 'public', href: routes.member(memberId), icon: 'user' },
    { key: 'edit', href: routes.accountProfile, icon: 'edit' },
    { key: 'tiers', href: routes.accountVerification, icon: 'idcard' },
    { key: 'privacy', href: routes.accountPrivacy, icon: 'lock' },
    { key: 'contacts', href: routes.accountContacts, icon: 'shield' },
    { key: 'reviews', href: routes.accountReviews, icon: 'star' },
    { key: 'reports', href: routes.myReports, icon: 'flag' },
  ];
  return (
    <section className="card acc-card" aria-labelledby="settings-title">
      <h2 className="h4" id="settings-title">
        {t('home.settings')}
      </h2>
      <ul className="acc-links">
        {links.map((link) => (
          <li key={link.key}>
            <Link href={link.href}>
              <Icon name={link.icon} size={20} />
              {t(`links.${link.key}`)}
              <span className="acc-go">
                <Icon name="chevron" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <form action={signOutAction}>
        <button type="submit" className="btn btn-line btn-sm">
          <Icon name="signout" />
          {t('signOut')}
        </button>
      </form>
    </section>
  );
}
