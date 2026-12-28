import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';
import type { Role } from '@/lib/account-rules';
import { can } from '@/lib/permissions';
import { routes } from '@/lib/routes';
import { UnreadCount } from '@/features/messages/UnreadCount';
import { Bell } from '@/features/news/Bell';
import { getUnreadTotal } from '@/server/services/messages';
import { getBell } from '@/server/services/news';
import { getViewer } from '@/server/services/session';
import { Brand } from './Brand';
import { Icon, type IconName } from './Icon';
import { PalmLeaves } from './PalmLeaves';

export type MemberTab = 'home' | 'stays' | 'trips' | 'events' | 'messages' | 'account';

const tabs: Array<{ id: MemberTab; href: string; icon: IconName }> = [
  { id: 'home', href: routes.home, icon: 'home' },
  { id: 'stays', href: routes.search, icon: 'search' },
  { id: 'trips', href: routes.plans, icon: 'map' },
  { id: 'messages', href: routes.messages, icon: 'chat' },
  { id: 'account', href: routes.account, icon: 'user' },
];

/** A tab in the menus: the member's, or the visitor's way in. */
type ShellTab = MemberTab | 'signIn';

export interface SiteShellProps {
  /**
   * Which menu: by default the one for whoever is looking (the member menu when she is
   * signed in, the visitor menu when not). Sign in and join always show the visitor menu.
   */
  variant?: 'session' | 'visitor';
  activeTab?: ShellTab;
  /**
   * What sticks to the bottom on phones. Members and visitors get the tab bar by default;
   * a listing replaces it with its booking bar.
   */
  bottomBar?: ReactNode;
  /**
   * The page fills the screen under the header and scrolls inside itself, with no
   * footer (Messages).
   */
  fill?: boolean;
  children: ReactNode;
}

/** Whose menu to show: the roles of whoever is signed in, or null for the visitor menu. */
async function menuRoles(variant: SiteShellProps['variant']): Promise<Role[] | null> {
  if (variant === 'visitor') return null;
  return (await getViewer())?.roles ?? null;
}

/** Her unread messages, for the badge on the Messages tab (it then checks for itself). */
async function unreadNow(): Promise<number> {
  const viewer = await getViewer();
  return viewer ? getUnreadTotal(viewer.id, new Date()) : 0;
}

/** What she has not read from Maskan, for the bell (it then checks for itself). */
async function bellNow(): Promise<number> {
  const viewer = await getViewer();
  return viewer ? (await getBell(viewer, new Date())).total : 0;
}

/** The pages everyone can browse, in the middle of the header for visitors and staff. */
const browseTabs: Array<{ id: MemberTab; href: string; icon: IconName }> = [
  { id: 'stays', href: routes.search, icon: 'search' },
  { id: 'trips', href: routes.plans, icon: 'map' },
  { id: 'events', href: routes.events, icon: 'calendar' },
];

/** The phone tab bar for visitors: what they can browse, and the way in. Join is in the header. */
const visitorTabs: Array<{ id: ShellTab; href: string; icon: IconName }> = [
  ...browseTabs,
  { id: 'signIn', href: routes.signIn, icon: 'user' },
];

/** The main menu in the middle of the header, the same style whoever is signed in. */
async function MainNav({
  items,
  activeTab,
  unread,
}: {
  items: Array<{ id: MemberTab; href: string; icon: IconName }>;
  activeTab?: ShellTab;
  /** Members only: shown on the Messages tab. */
  unread?: number;
}) {
  const t = await getTranslations('shell');
  return (
    <nav className="nav primary" aria-label={t('mainNav')}>
      {items.map((tab) => (
        <Link
          key={tab.id}
          className={tab.id === activeTab ? 'on' : undefined}
          href={tab.href}
          aria-current={tab.id === activeTab ? 'page' : undefined}
        >
          <Icon name={tab.icon} />
          {t(`nav.${tab.id}`)}
          {tab.id === 'messages' && unread !== undefined && <UnreadCount initial={unread} />}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The header: brand on the left, the main menu in the middle, her account actions on
 * the right. Visitors browse Stays, Trips and Events and can sign in or join; members get
 * their five tabs (Home is the main page) and the bell; staff browse and open the admin console.
 * Reads the session, so it renders inside a Suspense boundary.
 */
async function HeaderNav({ variant, activeTab }: Pick<SiteShellProps, 'variant' | 'activeTab'>) {
  const t = await getTranslations('shell');
  const roles = await menuRoles(variant);
  if (roles && can(roles, 'staff')) {
    return (
      <>
        <MainNav items={browseTabs} activeTab={activeTab} />
        <div className="nav end">
          <Link className="btn btn-teal btn-sm" href={routes.admin}>
            {t('admin')}
          </Link>
        </div>
      </>
    );
  }
  if (!roles) {
    return (
      <>
        <MainNav items={browseTabs} activeTab={activeTab} />
        <div className="nav end">
          <Link className="p-hide" href={routes.signIn}>
            {t('public.signIn')}
          </Link>
          <Link className="btn btn-teal btn-sm" href={routes.join}>
            {t('public.join')}
          </Link>
        </div>
      </>
    );
  }
  // Members have no Events tab: events open from Trips, so Trips stays lit there. Hosting
  // is part of the account.
  const [unread, bell] = await Promise.all([unreadNow(), bellNow()]);
  return (
    <>
      <MainNav
        items={tabs}
        activeTab={activeTab === 'events' ? 'trips' : activeTab}
        unread={unread}
      />
      <div className="nav end">
        <Bell key={bell} initial={bell} />
      </div>
    </>
  );
}

/** The phone tab bar: the member's five tabs, or the visitor's. Staff use the console. */
async function TabBar({ variant, activeTab }: Pick<SiteShellProps, 'variant' | 'activeTab'>) {
  const roles = await menuRoles(variant);
  if (roles && !can(roles, 'member')) return null;
  const t = await getTranslations('shell');
  const unread = roles ? await unreadNow() : 0;
  return (
    <nav className="tabbar" aria-label={t('mainNav')}>
      {(roles ? tabs : visitorTabs).map((tab) => (
        <Link
          key={tab.id}
          className={tab.id === activeTab ? 'on' : undefined}
          href={tab.href}
          aria-current={tab.id === activeTab ? 'page' : undefined}
        >
          <Icon name={tab.icon} size={22} />
          {t(`nav.${tab.id}`)}
          {tab.id === 'messages' && <UnreadCount initial={unread} />}
        </Link>
      ))}
    </nav>
  );
}

export async function SiteShell({
  variant = 'session',
  activeTab,
  bottomBar,
  fill = false,
  children,
}: SiteShellProps) {
  const t = await getTranslations('shell');
  return (
    <div className={fill ? 'mh fill' : 'mh'}>
      <header className="hdr">
        <div className="wrap">
          <Brand label={t('homeLabel')} />
          <Suspense fallback={<div className="nav" aria-hidden="true" />}>
            <HeaderNav variant={variant} activeTab={activeTab} />
          </Suspense>
        </div>
      </header>

      {children}

      {!fill && (
        <footer className="foot">
          <PalmLeaves />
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
              <Link href={routes.report()}>{t('footer.report')}</Link>
            </div>
            <div className="col-s">
              <h4>{t('footer.maskan')}</h4>
              <Link href={routes.guidelines}>{t('footer.guidelines')}</Link>
              <Link href={routes.help}>{t('footer.help')}</Link>
              <Link href={routes.accountPrivacy}>{t('footer.privacy')}</Link>
            </div>
            <div className="legal">
              <span>{t('footer.payment')}</span>
              <span>{t('footer.danger')}</span>
            </div>
          </div>
        </footer>
      )}

      {bottomBar ?? (
        <Suspense fallback={null}>
          <TabBar variant={variant} activeTab={activeTab} />
        </Suspense>
      )}
    </div>
  );
}
