import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { RemoveShift, ShiftForm } from '@/features/admin/ShiftForms';
import { shiftSpan, shiftTime } from '@/features/admin/shift-time';
import { AddStaffForm, ChangeStaffForm, RemoveStaffForm } from '@/features/admin/StaffForms';
import { AdminHead, DoneNote, Who } from '@/features/admin/ui';
import { istanbulDay } from '@/lib/shift-rules';
import { requireStaff } from '@/server/services/admin/core';
import { getTeam } from '@/server/services/admin/staff';
import type { Shift } from '@/types/admin';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.staff');
  return { title: t('title') };
}

/** Shifts shown for each person before "more". */
const SHOWN = 7;

async function ShiftList({ person, shifts }: { person: string; shifts: Shift[] }) {
  const t = await getTranslations('admin.staff');
  return (
    <ul className="checks" aria-label={t('shifts', { name: person })}>
      {shifts.map((shift) => (
        <li key={shift.id}>
          <span>{shiftSpan(shift)}</span>
          <RemoveShift id={shift.id} shift={`${person}, ${shiftSpan(shift)}`} />
        </li>
      ))}
    </ul>
  );
}

/** Who works the safety desk, who is on duty and when they work next. Admins only. */
async function StaffContent({ searchParams }: PageProps<'/admin/staff'>) {
  await connection();
  const now = new Date();
  const { staff, can } = await requireStaff('staff');
  const { done } = await searchParams;
  const team = await getTeam(staff, now);
  if (!team) notFound();
  const t = await getTranslations('admin.staff');
  const tr = await getTranslations('admin.roles');
  // Only an owner decides who is an admin or an owner.
  const owner = can('manageAdmins');
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      {done === 'removed' && <DoneNote>{t('left')}</DoneNote>}
      {!team.some((p) => p.duty.until) && (
        <p className="note" role="status">
          {t('nobody')}
        </p>
      )}
      <div className="case">
        <div className="col">
          {team.map(({ staff: person, duty, shifts, openCases }) => (
            <section key={person.id} className="card" aria-label={person.name}>
              <div className="li">
                <Who
                  name={person.name}
                  sub={`${tr(person.role)} · ${t('cases', { count: openCases })}`}
                />
                <span className={duty.until ? 'tag tag-teal' : 'tag tag-grey'}>
                  {duty.until
                    ? t('until', { time: shiftTime(duty.until, now) })
                    : duty.next
                      ? t('next', { time: shiftTime(duty.next, now) })
                      : t('noShift')}
                </span>
              </div>
              {shifts.length > 0 && (
                <ShiftList person={person.name} shifts={shifts.slice(0, SHOWN)} />
              )}
              {shifts.length > SHOWN && (
                <details>
                  <summary className="link">{t('more', { count: shifts.length - SHOWN })}</summary>
                  <ShiftList person={person.name} shifts={shifts.slice(SHOWN)} />
                </details>
              )}
              {person.id !== staff.id && (owner || person.role === 'moderator') && (
                <details>
                  <summary className="btn btn-line btn-sm">
                    {t('manage', { name: person.name })}
                  </summary>
                  <div className="col" style={{ paddingTop: 12 }}>
                    {owner && (
                      <ChangeStaffForm id={person.id} name={person.name} role={person.role} />
                    )}
                    <RemoveStaffForm id={person.id} name={person.name} />
                  </div>
                </details>
              )}
            </section>
          ))}
        </div>
        <aside className="col">
          <section className="card" aria-labelledby="add-title">
            <h2 className="t2" id="add-title">
              {t('add')}
            </h2>
            <ShiftForm
              people={team.map((p) => ({ id: p.staff.id, name: p.staff.name }))}
              today={istanbulDay(now)}
            />
          </section>
          <section className="card" aria-labelledby="join-title">
            <h2 className="t2" id="join-title">
              {t('join')}
            </h2>
            <AddStaffForm roles={owner ? ['moderator', 'supervisor', 'owner'] : ['moderator']} />
          </section>
        </aside>
      </div>
    </>
  );
}

export default function StaffPage(props: PageProps<'/admin/staff'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <StaffContent {...props} />
    </Suspense>
  );
}
