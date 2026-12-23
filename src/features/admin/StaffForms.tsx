'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { addStaffAction, changeStaffAction, removeStaffAction } from '@/server/actions/admin';
import type { StaffRole } from '@/types/admin';
import { ActionForm } from './ActionForm';

/** Puts a member on the staff. `roles` are the ones this staff member may give. */
export function AddStaffForm({ roles }: { roles: StaffRole[] }) {
  const t = useTranslations('admin.staff');
  const tr = useTranslations('admin.roles');
  return (
    <ActionForm action={addStaffAction} label={t('join')}>
      <div className="fld">
        <label htmlFor="staff-contact">{t('contact')}</label>
        <input id="staff-contact" name="contact" autoComplete="off" />
      </div>
      <div className="fld">
        <label htmlFor="staff-name">{t('name')}</label>
        <input id="staff-name" name="name" maxLength={40} autoComplete="off" />
      </div>
      <div className="fld">
        <label htmlFor="staff-role">{t('role')}</label>
        <select id="staff-role" name="role" defaultValue="moderator">
          {roles.map((r) => (
            <option key={r} value={r}>
              {tr(r)}
            </option>
          ))}
        </select>
      </div>
      <p className="hint">{t('joinHint')}</p>
      <button type="submit" className="btn btn-teal btn-full">
        {t('joinSubmit')}
      </button>
    </ActionForm>
  );
}

/** Another role for someone. Owners only. */
export function ChangeStaffForm({ id, name, role }: { id: string; name: string; role: StaffRole }) {
  const t = useTranslations('admin.staff');
  const tr = useTranslations('admin.roles');
  return (
    <ActionForm action={changeStaffAction} hidden={{ id }} label={t('changeLabel', { name })}>
      <div className="fld">
        <label htmlFor={`role-${id}`}>{t('role')}</label>
        <select key={role} id={`role-${id}`} name="role" defaultValue={role}>
          {(['moderator', 'supervisor', 'owner'] as const).map((r) => (
            <option key={r} value={r}>
              {tr(r)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <button type="submit" className="btn btn-line btn-sm">
          {t('changeSubmit')}
        </button>
      </div>
    </ActionForm>
  );
}

/** Asks first: she is signed out at once. */
export function RemoveStaffForm({ id, name }: { id: string; name: string }) {
  const t = useTranslations('admin.staff');
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(true)}>
          {t('leave')}
        </button>
      </div>
    );
  }
  return (
    <ActionForm action={removeStaffAction} hidden={{ id }} label={t('leaveLabel', { name })}>
      <p>{t('leaveBody', { name })}</p>
      <div className="row">
        <button type="submit" className="btn btn-danger btn-sm">
          {t('leaveSubmit', { name })}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
          {t('leaveKeep')}
        </button>
      </div>
    </ActionForm>
  );
}
