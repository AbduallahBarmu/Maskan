import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { pageHref, pageOf } from '@/lib/paging';
import { requireStaff } from '@/server/services/admin/core';
import { AdminHead, DoneNote, FilterBar, FilterSelect, TablePager, Who } from '@/features/admin/ui';
import { getUserCities, getUsers, type UserFilter } from '@/server/services/admin/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.users');
  return { title: t('title') };
}

const TIERS = ['pending', 'verified', 'trusted'] as const;
const ROLES = ['traveler', 'host', 'organizer'] as const;
const STATUSES = ['active', 'pending', 'onHold', 'banned'] as const;
/** Days since she joined. */
const JOINED = ['7', '30', '90', '365'] as const;

const one = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;

/** Every member, newest first. Contact details are masked; the record shows more. */
async function AdminUsersContent({ searchParams }: PageProps<'/admin/users'>) {
  await connection();
  await requireStaff('members');
  const t = await getTranslations('admin');
  const params = await searchParams;
  const cities = await getUserCities();
  const filter: UserFilter = {
    q: typeof params.q === 'string' ? params.q : undefined,
    tier: one(params.tier, TIERS),
    role: one(params.role, ROLES),
    city: one(params.city, cities),
    joinedDays: Number(one(params.joined, JOINED)) || undefined,
    status: one(params.status, STATUSES),
  };
  const page = pageOf(await getUsers(filter, new Date()), params.page);
  const joined = (day: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(day),
    );

  return (
    <>
      <AdminHead eyebrow={t('users.eyebrow', { count: page.total })} title={t('users.title')} />
      {params.done === 'deleted' && <DoneNote>{t('users.deleted')}</DoneNote>}
      <FilterBar
        label={t('users.filters')}
        action="/admin/users"
        active={Object.values(filter).some(Boolean)}
      >
        <div className="fld">
          <label htmlFor="filter-q">{t('users.search')}</label>
          <input id="filter-q" name="q" type="search" defaultValue={filter.q} />
        </div>
        <FilterSelect
          name="tier"
          label={t('users.col.tier')}
          value={filter.tier}
          options={TIERS.map((v) => ({ value: v, label: t(`tier.${v}`) }))}
        />
        <FilterSelect
          name="role"
          label={t('users.col.roles')}
          value={filter.role}
          options={ROLES.map((v) => ({ value: v, label: t(`memberRoles.${v}`) }))}
        />
        <FilterSelect
          name="city"
          label={t('users.col.city')}
          value={filter.city}
          options={cities.map((v) => ({ value: v, label: v }))}
        />
        <FilterSelect
          name="joined"
          label={t('users.col.joined')}
          value={filter.joinedDays ? String(filter.joinedDays) : undefined}
          options={JOINED.map((v) => ({ value: v, label: t('users.lastDays', { days: v }) }))}
        />
        <FilterSelect
          name="status"
          label={t('users.col.status')}
          value={filter.status}
          options={STATUSES.map((v) => ({ value: v, label: t(`standing.${v}`) }))}
        />
      </FilterBar>
      <section className="card" aria-label={t('users.title')}>
        {page.total === 0 ? (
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
              {page.rows.map(({ member, contact, status }) => (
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
        {page.total > 0 && (
          <TablePager
            name={t('users.title')}
            page={page}
            href={(n) =>
              pageHref(
                '/admin/users',
                {
                  q: filter.q,
                  tier: filter.tier,
                  role: filter.role,
                  city: filter.city,
                  joined: filter.joinedDays?.toString(),
                  status: filter.status,
                },
                n,
              )
            }
          />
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
