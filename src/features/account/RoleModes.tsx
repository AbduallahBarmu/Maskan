'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Role } from '@/lib/account-rules';

const modes = [
  { role: 'traveler', key: 'traveling' },
  { role: 'host', key: 'hosting' },
  { role: 'organizer', key: 'organizing' },
] as const;

/** Which side of Maskan she is using now. Saved with the account in Phase 2. */
export function RoleModes({ roles }: { roles: Role[] }) {
  const t = useTranslations('account');
  const [mode, setMode] = useState<Role>(roles[0] ?? 'traveler');
  return (
    <div className="col-s" role="group" aria-labelledby="mode-label">
      <span className="lbl" id="mode-label">
        {t('mode')}
      </span>
      <div className="row">
        {modes.map(({ role, key }) => (
          <button
            key={role}
            type="button"
            className={mode === role ? 'chip on' : 'chip'}
            aria-pressed={mode === role}
            onClick={() => setMode(role)}
          >
            {t(`modes.${key}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
