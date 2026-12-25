import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { formatLeft, type Priority, type TimeLeft } from '@/lib/admin-rules';
import type { Page } from '@/lib/paging';

/** A name with a small avatar and a second line, as in the design's tables. */
export function Who({ name, sub }: { name: string; sub?: ReactNode }) {
  return (
    <div className="who">
      <Avatar name={name || '?'} size="sm" />
      <div>
        <b>{name}</b>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

/** The time left: green, amber past half of it, red only once it is late. */
export async function Sla({ left }: { left: TimeLeft }) {
  const tone = left.minutes <= 0 ? 'sla' : left.tone === 'ok' ? 'sla ok' : 'sla mid';
  return <span className={tone}>{await leftText(left)}</span>;
}

/** "1 h 48 min", or how late it is: "5 days late". */
export async function leftText({ minutes }: TimeLeft): Promise<string> {
  const t = await getTranslations('admin.time');
  const { h, m } = formatLeft(minutes);
  const time =
    h >= 48 ? t('d', { count: Math.floor(h / 24) }) : h > 0 ? t('hm', { h, m }) : t('m', { m });
  return minutes > 0 ? time : t('late', { time });
}

export async function PriorityTag({ priority }: { priority: Priority }) {
  const t = await getTranslations('admin');
  const tone =
    priority === 'urgent' ? 'tag tag-red' : priority === 'high' ? 'tag tag-amber' : 'tag tag-grey';
  return <span className={tone}>{t(`priority.${priority}`)}</span>;
}

/** Page title with its eyebrow line and actions on the right. */
export function AdminHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="ahead">
      <div className="col-s" style={{ gap: 6 }}>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 className="d2">{title}</h1>
      </div>
      {children}
    </div>
  );
}

/** Filter tabs that are links, so each filter has its own address. */
export function FilterTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: Array<{ href: string; label: string; on: boolean }>;
}) {
  return (
    <nav aria-label={label} className="row" style={{ gap: 8 }}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={tab.on ? 'chip on' : 'chip'}
          aria-current={tab.on ? 'page' : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * A table's filters, in the order of its columns, so what is chosen is what the rows show.
 * A plain form: the address keeps the choices.
 */
export async function FilterBar({
  label,
  action,
  active,
  children,
}: {
  label: string;
  action: string;
  /** Something is chosen: offer to clear it. */
  active: boolean;
  children: ReactNode;
}) {
  const t = await getTranslations('admin.filters');
  return (
    <form className="fbar" role="search" aria-label={label} action={action}>
      {children}
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="btn btn-teal">
          {t('apply')}
        </button>
        {active && (
          <Link className="btn btn-ghost" href={action}>
            {t('clear')}
          </Link>
        )}
      </div>
    </form>
  );
}

/** One of a filter's choices, or "Any". */
export async function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string | undefined;
  options: Array<{ value: string; label: string }>;
}) {
  const t = await getTranslations('admin.filters');
  return (
    <div className="fld">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select id={`filter-${name}`} name={name} defaultValue={value ?? ''}>
        <option value="">{t('any')}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A status line after a redirect: "Layla is verified." */
export function DoneNote({ children }: { children: ReactNode }) {
  return (
    <p className="note teal" role="status">
      {children}
    </p>
  );
}

/** Under a table: which rows it shows, and arrows to the others. Each page has its address. */
export async function TablePager({
  name,
  page: { page, pages, from, to, total },
  href,
}: {
  /** What the table lists, for screen readers. */
  name: string;
  page: Page<unknown>;
  href: (page: number) => string;
}) {
  const t = await getTranslations('admin.pager');
  const arrow = (n: number, label: string, icon: 'arrowLeft' | 'arrowRight') =>
    n < 1 || n > pages ? (
      <span className="btn btn-line btn-sm pager-off" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
    ) : (
      <Link className="btn btn-line btn-sm" href={href(n)} scroll={false} aria-label={label}>
        <Icon name={icon} size={18} />
      </Link>
    );
  return (
    <div className="pager">
      <span className="muted" role="status">
        {t('rows', { from, to, total })}
      </span>
      {pages > 1 && (
        <nav className="row" aria-label={t('label', { name })}>
          {arrow(page - 1, t('previous', { name }), 'arrowLeft')}
          <span className="strong">{t('page', { page, pages })}</span>
          {arrow(page + 1, t('next', { name }), 'arrowRight')}
        </nav>
      )}
    </div>
  );
}
