import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { getStaffViewer } from '@/server/services/admin/core';
import { AdminHead, DoneNote, Who } from '@/features/admin/ui';
import { getUsers, type UserFilter } from '@/server/services/admin/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.users');
  return { title: t('title') };
}

const one = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;

/** Every member, newest first. Contact details are masked; the record shows more. */
async function AdminUsersContent({ searchParams }: PageProps<'/admin/users'>) {
  await connection();
  await getStaffViewer();
  const t = await getTranslations('admin');
  const params = await searchParams;
  const filter: UserFilter = {
    q: typeof params.q === 'string' ? params.q : undefined,
    tier: one(params.tier, ['pending', 'verified', 'trusted'] as const),
    status: one(params.status, ['active', 'pending', 'onHold', 'banned'] as const),
    role: one(params.role, ['traveler', 'host', 'organizer'] as const),
  };
  const rows = await getUsers(filter);
  const joined = (day: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(day),
    );

  return (
    <>
      <AdminHead eyebrow={t('users.eyebrow', { count: rows.length })} title={t('users.title')} />
      {params.done === 'deleted' && <DoneNote>{t('users.deleted')}</DoneNote>}
      <form
        className="row"
        style={{ gap: 12, alignItems: 'end' }}
        role="search"
        aria-label={t('users.filters')}
      >
        <div className="fld" style={{ minWidth: 220 }}>
          <label htmlFor="users-q">{t('users.search')}</label>
          <input id="users-q" name="q" type="search" defaultValue={filter.q} />
        </div>
        <div className="fld">
          <label htmlFor="users-tier">{t('users.tier')}</label>
          <select id="users-tier" name="tier" defaultValue={filter.tier ?? ''}>
            <option value="">{t('users.any')}</option>
            {(['pending', 'verified', 'trusted'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`tier.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="users-status">{t('users.status')}</label>
          <select id="users-status" name="status" defaultValue={filter.status ?? ''}>
            <option value="">{t('users.any')}</option>
            {(['active', 'pending', 'onHold', 'banned'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`standing.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="users-role">{t('users.role')}</label>
          <select id="users-role" name="role" defaultValue={filter.role ?? ''}>
            <option value="">{t('users.any')}</option>
            {(['traveler', 'host', 'organizer'] as const).map((v) => (
              <option key={v} value={v}>
                {t(`memberRoles.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-line">
          {t('users.apply')}
        </button>
      </form>
      <section className="card" aria-label={t('users.title')}>
        {rows.length === 0 ? (
          <p className="muted">{t('users.empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('users.col.woman')}</th>
                <th scope="col">{t('users.col.tier')}</th>
                <th scope="col">{t('users.col.roles')}</th>
                <th scope="col">{t('users.col.city')}</th>
                <th scope="col">{t('users.col.joined')}</th>
                <th scope="col">{t('users.col.status')}</th>
                <th scope="col">
                  <span className="sr-only">{t('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ member, contact, status }) => (
                <tr key={member.id}>
                  <td data-l={t('users.col.woman')}>
                    <Who name={member.firstName} sub={contact} />
                  </td>
                  <td data-l={t('users.col.tier')}>{t(`tier.${member.tier}`)}</td>
                  <td data-l={t('users.col.roles')}>
                    {member.roles.map((r) => t(`memberRoles.${r as 'traveler'}`)).join(', ')}
                  </td>
                  <td data-l={t('users.col.city')}>{member.city}</td>
                  <td data-l={t('users.col.joined')}>{joined(member.memberSince)}</td>
                  <td data-l={t('users.col.status')}>
                    <span
                      className={
                        status === 'banned'
                          ? 'tag tag-red'
                          : status === 'onHold'
                            ? 'tag tag-amber'
                            : status === 'pending'
                              ? 'tag tag-grey'
                              : 'tag tag-teal'
                      }
                    >
                      {t(`standing.${status}`)}
                    </span>
                  </td>
                  <td className="act">
                    <Link
                      className="btn btn-sm btn-line"
                      href={`/admin/users/${member.id}`}
                      aria-label={t('users.openName', { name: member.firstName })}
                    >
                      {t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

export default function AdminUsers(props: PageProps<'/admin/users'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminUsersContent {...props} />
    </Suspense>
  );
}
