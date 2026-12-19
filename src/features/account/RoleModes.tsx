'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import type { AccountMode } from '@/lib/account-rules';
import { setModeAction } from '@/server/actions/profile';

const modes = [
  { role: 'traveler', key: 'traveling', icon: 'map' },
  { role: 'host', key: 'hosting', icon: 'home' },
  { role: 'organizer', key: 'organizing', icon: 'users' },
] as const;

/** Which side of Maskan she is using now. Saved with her account; the page leads with it. */
export function RoleModes({
  mode: saved,
  sides,
}: {
  mode: AccountMode;
  /** Only the sides she has; the page shows this only when there are two or more. */
  sides: readonly AccountMode[];
}) {
  const t = useTranslations('account');
  const router = useRouter();
  const [mode, setMode] = useState<AccountMode>(saved);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function choose(next: AccountMode) {
    if (next === mode) return;
    const before = mode;
    setMode(next);
    setFailed(false);
    startTransition(async () => {
      const ok = await setModeAction(next).catch(() => false);
      if (!ok) {
        setMode(before);
        setFailed(true);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="acc-mode" aria-busy={pending}>
      <span className="acc-lbl" id="mode-label">
        {t('home.showFirst')}
      </span>
      <div className="acc-seg" role="group" aria-labelledby="mode-label">
        {modes
          .filter(({ role }) => sides.includes(role))
          .map(({ role, key, icon }) => (
            <button
              key={role}
              type="button"
              aria-pressed={mode === role}
              onClick={() => choose(role)}
            >
              <Icon name={icon} />
              {t(`modes.${key}`)}
            </button>
          ))}
      </div>
      {failed && (
        <p className="err" role="alert">
          {t('modeFailed')}
        </p>
      )}
    </div>
  );
}
