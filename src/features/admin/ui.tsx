import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { formatLeft, type Priority, type TimeLeft } from '@/lib/admin-rules';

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

/** "1 h 48 min" in the colour of how close it is to the limit. */
export async function Sla({ left }: { left: TimeLeft }) {
  const t = await getTranslations('admin');
  const parts = formatLeft(left.minutes);
  const tone = left.tone === 'ok' ? 'sla ok' : left.tone === 'mid' ? 'sla mid' : 'sla';
  return (
    <span className={tone}>
      {parts
        ? parts.h > 0
          ? t('time.hm', { h: parts.h, m: parts.m })
          : t('time.m', { m: parts.m })
        : t('time.overdue')}
    </span>
  );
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

/** A status line after a redirect: "Layla is verified." */
export function DoneNote({ children }: { children: ReactNode }) {
  return (
    <p className="note teal" role="status">
      {children}
    </p>
  );
}
