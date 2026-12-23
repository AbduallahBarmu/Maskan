'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { isStaffRole, type Permission, type PermissionRole } from '@/lib/role-permissions';
import { saveRoleAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

interface Setting {
  permission: Permission;
  allowed: boolean;
  recommended: boolean;
  affected: number;
}

/**
 * A role's switches. Nothing is saved by a switch: what would change, and for how many
 * people, is listed beside them first.
 */
export function RoleForm({
  role,
  groups,
}: {
  role: PermissionRole;
  groups: Array<{ title: string; settings: Setting[] }>;
}) {
  const t = useTranslations('admin.rolePage');
  const tp = useTranslations('admin.perms');
  const all = groups.flatMap((g) => g.settings);
  const [now, setNow] = useState<Partial<Record<Permission, boolean>>>({});
  const valueOf = (s: Setting) => now[s.permission] ?? s.allowed;
  const changed = all.filter((s) => valueOf(s) !== s.allowed);
  const word = (on: boolean) => (on ? 'on' : 'off');
  return (
    <div className="case">
      <div className="col">
        {groups.map((group) => (
          <section key={group.title} className="card" aria-label={group.title}>
            <h2 className="t2">{group.title}</h2>
            <div>
              {group.settings.map((s) => {
                const on = valueOf(s);
                return (
                  <label key={s.permission} className="swt">
                    <span>
                      {tp(s.permission)}
                      {on !== s.recommended && (
                        <small className="muted">
                          {t(s.recommended ? 'recommendedOn' : 'recommendedOff')}
                        </small>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={on}
                      onChange={(e) => setNow({ ...now, [s.permission]: e.target.checked })}
                    />
                  </label>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <aside>
        <section className="card" aria-labelledby="changes-title">
          <h2 className="t2" id="changes-title">
            {t('changes')}
          </h2>
          <ActionForm action={saveRoleAction} hidden={{ role }} label={t('changes')}>
            <div role="status">
              {changed.length === 0 ? (
                <p className="muted">{t('noChanges')}</p>
              ) : (
                <ul className="checks">
                  {changed.map((s) => (
                    <li key={s.permission}>
                      <span>{t(s.allowed ? 'turnOff' : 'turnOn', { what: tp(s.permission) })}</span>
                      {t('affects', { count: s.affected })}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {changed.map((s) => (
              <input
                key={s.permission}
                type="hidden"
                name="set"
                value={`${s.permission}:${word(s.allowed)}:${word(!s.allowed)}`}
              />
            ))}
            {changed.length > 0 && (
              <>
                <p className="hint">{t(isStaffRole(role) ? 'whenStaff' : 'whenMember')}</p>
                <button type="submit" className="btn btn-teal btn-full">
                  {t('save')}
                </button>
                <button type="button" className="btn btn-ghost btn-full" onClick={() => setNow({})}>
                  {t('undo')}
                </button>
              </>
            )}
          </ActionForm>
        </section>
      </aside>
    </div>
  );
}
