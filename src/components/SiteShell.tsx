import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { languageNames, rtlLocales, type Locale } from '@/i18n/locales';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';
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

export interface LanguageLink {
  href: string;
  label: string;
  lang: Locale;
}

export interface SiteShellProps {
  /** Signed-out visitors see the marketing header; members see the five-item pill. */
  variant: 'public' | 'member';
  locale?: Locale;
  activeTab?: MemberTab;
  /** Link to the page in the other language. Defaults to the translated sample listing. */
  languageLink?: LanguageLink;
  /**
   * What sticks to the bottom on phones. Members get the tab bar by default;
   * a listing replaces it with its booking bar.
   */
  bottomBar?: ReactNode;
  children: ReactNode;
}

/** Until every page is translated, English pages link to the Arabic sample listing. */
const defaultLanguageLink: LanguageLink = {
  href: routes.listingAr(ARABIC_SAMPLE_LISTING),
  label: languageNames.ar,
  lang: 'ar',
};

function LangLink({ link, className }: { link: LanguageLink; className?: string }) {
  return (
    <Link className={className} href={link.href} lang={link.lang}>
      {link.label}
    </Link>
  );
}

export async function SiteShell({
  variant,
  locale = 'en',
  activeTab,
  languageLink = defaultLanguageLink,
  bottomBar,
  children,
}: SiteShellProps) {
  const t = await getTranslations({ locale, namespace: 'shell' });
  const tabBar =
    variant === 'member' ? (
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
    ) : null;

  return (
    <div className="mh" dir={rtlLocales.has(locale) ? 'rtl' : 'ltr'} lang={locale}>
      <header className="hdr">
        <div className="wrap">
          <Brand label={t('homeLabel')} />
          {variant === 'public' ? (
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
              <LangLink className="d-only" link={languageLink} />
              <Link className="p-hide" href={routes.signIn}>
                {t('public.signIn')}
              </Link>
              <Link className="btn btn-teal btn-sm" href={routes.join}>
                {t('public.join')}
              </Link>
            </nav>
          ) : (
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
              <div className="nav">
                <Link className="d-only" href={routes.hosting}>
                  {t('hosting')}
                </Link>
                <LangLink link={languageLink} />
              </div>
            </>
          )}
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
            <LangLink link={languageLink} />
          </div>
          <div className="legal">
            <span>{t('footer.payment')}</span>
            <span>{t('footer.danger')}</span>
          </div>
        </div>
      </footer>

      {bottomBar ?? tabBar}
    </div>
  );
}
