'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { KeyToggle } from '@/components/KeyLink';

/** One chat in the list, worked out on the server. */
export interface ThreadRow {
  id: string;
  href: string;
  name: string;
  photo?: string;
  /** Group chats: two members, shown as stacked avatars. */
  faces?: Array<{ name: string; photo?: string }>;
  preview: string;
  /** "2m", "Yesterday", "Nov 18". */
  time: string;
  unread: number;
}

/** Chats are about a stay, with one other member; groups belong to a plan or an event. */
const KINDS = [
  { kind: 'chats', icon: 'chat' },
  { kind: 'groups', icon: 'users' },
] as const;
type Kind = (typeof KINDS)[number]['kind'];

/** Search by name, chats or groups only, then the rows: each whole row opens its chat. */
export function ThreadRows({ rows }: { rows: ThreadRow[] }) {
  const t = useTranslations('messages');
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<Kind | null>(null);
  const { id: activeId } = useParams<{ id?: string }>();
  const wanted = query.trim().toLocaleLowerCase();
  const shown = rows.filter(
    (r) =>
      (!only || only === (r.faces ? 'groups' : 'chats')) &&
      r.name.toLocaleLowerCase().includes(wanted),
  );

  return (
    <>
      <div className="mx-search-row">
        <label className="mx-search">
          <Icon name="search" />
          <input
            type="search"
            placeholder={t('search')}
            aria-label={t('searchLabel')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="mx-kinds" role="group" aria-label={t('kinds.label')}>
          {KINDS.map(({ kind, icon }) => (
            <KeyToggle
              key={kind}
              icon={icon}
              label={t(`kinds.${kind}`)}
              on={only === kind}
              onPress={() => setOnly(only === kind ? null : kind)}
            />
          ))}
        </div>
      </div>
      <ul className="mx-rows">
        {shown.map((row) => {
          const active = row.id === activeId;
          const className = ['mx-row', active && 'on', row.unread > 0 && 'has-new']
            .filter(Boolean)
            .join(' ');
          return (
            <li key={row.id}>
              <Link
                className={className}
                href={row.href}
                aria-current={active ? 'page' : undefined}
              >
                {row.faces && row.faces.length > 1 ? (
                  <span
                    className="stack"
                    role="img"
                    aria-label={t('groupFaces', { name: row.name })}
                  >
                    {row.faces.slice(0, 2).map((face) => (
                      <Avatar key={face.name} name={face.name} photo={face.photo} size="sm" />
                    ))}
                  </span>
                ) : (
                  <Avatar name={row.name} photo={row.photo ?? row.faces?.[0]?.photo} />
                )}
                <span className="mx-row-text">
                  <span className="nm">
                    {row.faces && <Icon name="users" size={15} />}
                    <span>{row.name}</span>
                  </span>
                  <span className="pv">{row.preview}</span>
                </span>
                <span className="mx-meta">
                  {row.time && <span>{row.time}</span>}
                  {row.unread > 0 && (
                    <span className="unread-n" aria-label={t('unreadCount', { count: row.unread })}>
                      {row.unread > 99 ? '99+' : row.unread}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && (
        <p className="mx-nomatch" role="status">
          {only && !wanted
            ? t(only === 'groups' ? 'kinds.noGroups' : 'kinds.noChats')
            : t('noMatch', { kind: only ?? 'all', query: query.trim() })}
        </p>
      )}
    </>
  );
}
