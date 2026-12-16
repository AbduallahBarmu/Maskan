import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';
import type { Role } from '@/lib/account-rules';
import { can } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { getViewer } from '@/server/services/session';
import { Brand } from './Brand';
import { Icon, type IconName } from './Icon';
import { Pattern } from './Pattern';

export type MemberTab = 'home' | 'stays' | 'trips' | 'messages' | 'account';

const tabs: Array<{ id: MemberTab; href: string; icon: IconName }> = [
  { id: 'home', href: routes.memberHome, icon: 'home' },
  { id: 'stays', href: routes.search, icon: 'search' },
  { id: 'trips', href: routes.plans, icon: 'map' },
  { id: 'messages', href: routes.messages, icon: 'chat' },
  { id: 'account', href: routes.account, icon: 'user' },
];

export interface SiteShellProps {
  /**
   * Which menu: by default the one for whoever is looking (the member menu when she is
   * signed in, the visitor menu when not). Sign in and join always show the visitor menu.
   */
  variant?: 'session' | 'visitor';
  activeTab?: MemberTab;
  /**
   * What sticks to the bottom on phones. Members get the tab bar by default;
   * a listing replaces it with its booking bar.
   */
  bottomBar?: ReactNode;
  children: ReactNode;
}

/** Whose menu to show: the roles of whoever is signed in, or null for the visitor menu. */
async function menuRoles(variant: SiteShellProps['variant']): Promise<Role[] | null> {
  if (variant === 'visitor') return null;
  return (await getViewer())?.roles ?? null;
}

/** The header menu. Reads the session, so it renders inside a Suspense boundary. */
async function HeaderNav({ variant, activeTab }: Pick<SiteShellProps, 'variant' | 'activeTab'>) {
  const t = await getTranslations('shell');
  const roles = await menuRoles(variant);
  if (roles && can(roles, 'staff')) {
    return (
      <nav className="nav" aria-label={t('mainNav')}>
        <Link className="d-only" href={routes.search}>
          {t('public.stays')}
        </Link>
        <Link className="d-only" href={routes.plans}>
          {t('public.plans')}
        </Link>
        <Link className="d-only" href={routes.events}>
          {t('public.events')}
        </Link>
        <Link className="btn btn-teal btn-sm" href={routes.admin}>
          {t('admin')}
        </Link>
      </nav>
    );
  }
  if (!roles) {
    return (
      <nav className="nav" aria-label={t('mainNav')}>
        <Link className="d-only" href={routes.search}>
          {t('public.stays')}
        </Link>
        <Link className="d-only" href={routes.plans}>
          {t('public.plans')}
        </Link>
        <Link className="d-only" href={routes.events}>
          {t('public.events')}
        </Link>
        <Link className="d-only" href={routes.trust}>
          {t('footer.howTrust')}
        </Link>
        <Link className="p-hide" href={routes.signIn}>
          {t('public.signIn')}
        </Link>
        <Link className="btn btn-teal btn-sm" href={routes.join}>
          {t('public.join')}
        </Link>
      </nav>
    );
  }
  return (
    <>
      <nav className="nav signed" aria-label={t('mainNav')}>
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            className={tab.id === activeTab ? 'on' : undefined}
            href={tab.href}
            aria-current={tab.id === activeTab ? 'page' : undefined}
          >
            <Icon name={tab.icon} />
            {t(`nav.${tab.id}`)}
          </Link>
        ))}
      </nav>
      {can(roles, 'host') && (
        <div className="nav">
          <Link className="d-only" href={routes.hosting}>
            {t('hosting')}
          </Link>
        </div>
      )}
    </>
  );
}

/** The phone tab bar, for members only. */
async function TabBar({ variant, activeTab }: Pick<SiteShellProps, 'variant' | 'activeTab'>) {
  const roles = await menuRoles(variant);
  if (!roles || !can(roles, 'member')) return null;
  const t = await getTranslations('shell');
  return (
    <nav className="tabbar" aria-label={t('mainNav')}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          className={tab.id === activeTab ? 'on' : undefined}
          href={tab.href}
          aria-current={tab.id === activeTab ? 'page' : undefined}
        >
          <Icon name={tab.icon} size={22} />
          {t(`nav.${tab.id}`)}
        </Link>
      ))}
    </nav>
  );
}

export async function SiteShell({
  variant = 'session',
  activeTab,
  bottomBar,
  children,
}: SiteShellProps) {
  const t = await getTranslations('shell');
  return (
    <div className="mh">
      <header className="hdr">
        <div className="wrap">
          <Brand label={t('homeLabel')} />
          <Suspense fallback={<div className="nav" aria-hidden="true" />}>
            <HeaderNav variant={variant} activeTab={activeTab} />
          </Suspense>
        </div>
      </header>

      {children}

      <footer className="foot">
        <Pattern tone="gold" />
        <div className="wrap">
          <div className="col">
            <Brand label={t('homeLabel')} />
            <p style={{ maxWidth: '22em' }}>{t('footer.tagline')}</p>
          </div>
          <div className="col-s">
            <h4>{t('footer.explore')}</h4>
            <Link href={routes.search}>{t('footer.findStay')}</Link>
            <Link href={routes.plans}>{t('footer.travelPlans')}</Link>
            <Link href={routes.events}>{t('footer.events')}</Link>
          </div>
          <div className="col-s">
            <h4>{t('footer.hosting')}</h4>
            <Link href={routes.hosting}>{t('footer.openHome')}</Link>
            <Link href={routes.trust}>{t('footer.howTrust')}</Link>
            <Link href={routes.report}>{t('footer.report')}</Link>
          </div>
          <div className="col-s">
            <h4>{t('footer.maskan')}</h4>
            <Link href={routes.guidelines}>{t('footer.guidelines')}</Link>
            <Link href={routes.account}>{t('footer.privacy')}</Link>
          </div>
          <div className="legal">
            <span>{t('footer.payment')}</span>
            <span>{t('footer.danger')}</span>
          </div>
        </div>
      </footer>

      {bottomBar ?? (
        <Suspense fallback={null}>
          <TabBar variant={variant} activeTab={activeTab} />
        </Suspense>
      )}
    </div>
  );
}
