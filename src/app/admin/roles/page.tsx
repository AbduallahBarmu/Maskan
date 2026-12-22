import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { RoleForm } from '@/features/admin/RoleForm';
import { AdminHead, DoneNote, FilterTabs } from '@/features/admin/ui';
import {
  ALWAYS_FOR_MEMBERS,
  isPermissionRole,
  isStaffRole,
  PERMISSION_ROLES,
  STAFF_GROUPS,
  staffGroupOf,
  type StaffPermission,
} from '@/lib/role-permissions';
import { requireStaff } from '@/server/services/admin/core';
import { getRoleSettings } from '@/server/services/admin/roles';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.rolePage');
  return { title: t('title') };
}

/** Owners choose what each role may do. What is locked is shown, so nobody looks for it. */
async function RolesContent({ searchParams }: PageProps<'/admin/roles'>) {
  await connection();
  const { staff } = await requireStaff('permissions');
  const { role: asked, done } = await searchParams;
  const role = isPermissionRole(asked) ? asked : 'supervisor';
  const found = await getRoleSettings(staff, role);
  if (!found) notFound();
  const t = await getTranslations('admin.rolePage');
  const tr = await getTranslations('admin.roleNames');
  const tp = await getTranslations('admin.perms');
  const forStaff = isStaffRole(role);
  const groups = forStaff
    ? STAFF_GROUPS.map((group) => ({
        title: t(`groups.${group}`),
        settings: found.settings.filter(
          (s) => staffGroupOf(s.permission as StaffPermission) === group,
        ),
      })).filter((g) => g.settings.length > 0)
    : [{ title: t('groups.start'), settings: found.settings }];
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <FilterTabs
        label={t('tabs')}
        tabs={PERMISSION_ROLES.map((r) => ({
          href: `/admin/roles?role=${r}`,
          label: tr(r),
          on: r === role,
        }))}
      />
      {done === 'saved' && <DoneNote>{t('saved', { role: tr(role) })}</DoneNote>}
      <p className="muted">
        {t(forStaff ? 'introStaff' : 'introMember', { role: tr(role), count: found.people })}
      </p>
      <RoleForm
        // A saved change starts the form again from what is stored now.
        key={`${role}:${found.settings.map((s) => Number(s.allowed)).join('')}`}
        role={role}
        groups={groups}
      />
      <section className="card" aria-labelledby="locked-title">
        <h2 className="t2" id="locked-title">
          {t(forStaff ? 'lockedStaff' : 'lockedMember')}
        </h2>
        <ul className="checks">
          {forStaff
            ? found.locked.map((key) => (
                <li key={key}>
                  <span>{tp(key)}</span>
                </li>
              ))
            : ALWAYS_FOR_MEMBERS.map((key) => (
                <li key={key}>
                  <span>{t(`always.${key}`)}</span>
                </li>
              ))}
        </ul>
        <p className="hint">{t(forStaff ? 'lockedStaffWhy' : 'lockedMemberWhy')}</p>
      </section>
    </>
  );
}

export default function RolesPage(props: PageProps<'/admin/roles'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <RolesContent {...props} />
    </Suspense>
  );
}
