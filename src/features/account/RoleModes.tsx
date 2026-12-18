'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { AccountMode } from '@/lib/account-rules';
import { setModeAction } from '@/server/actions/profile';

const modes = [
  { role: 'traveler', key: 'traveling' },
  { role: 'host', key: 'hosting' },
  { role: 'organizer', key: 'organizing' },
] as const;

/** Which side of Maskan she is using now. Saved with her account; the page leads with it. */
export function RoleModes({ mode: saved }: { mode: AccountMode }) {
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
    <div className="col-s" role="group" aria-labelledby="mode-label" aria-busy={pending}>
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
            onClick={() => choose(role)}
          >
            {t(`modes.${key}`)}
          </button>
        ))}
      </div>
      <p className="hint">{t('modeHint')}</p>
      {failed && (
        <p className="err" role="alert">
          {t('modeFailed')}
        </p>
      )}
    </div>
  );
}
