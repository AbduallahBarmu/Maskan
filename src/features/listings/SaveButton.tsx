'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';
import { setSavedAction } from '@/server/actions/saved';

export interface SaveButtonProps {
  listingId: string;
  /** Host's first name, for the button's spoken label. */
  hostName: string;
  saved: boolean;
  /** Visitors are sent to sign in, then back here. */
  signedIn: boolean;
}

/** The heart on a stay: saves it to her account, or takes a visitor to sign in. */
export function SaveButton({ listingId, hostName, saved: initial, signedIn }: SaveButtonProps) {
  const t = useTranslations('search.card');
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!signedIn) {
      const here = window.location.pathname + window.location.search;
      router.push(`${routes.signIn}?${new URLSearchParams({ next: here })}`);
      return;
    }
    const next = !saved;
    setSaved(next);
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await setSavedAction(listingId, next);
        if (!result.ok) throw new Error(result.reason);
      } catch {
        setSaved(!next);
        setFailed(true);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        className={saved ? 'heart on' : 'heart'}
        aria-pressed={saved}
        aria-label={t('save', { name: hostName })}
        aria-busy={pending || undefined}
        onClick={onClick}
      >
        <Icon name="heart" size={18} />
      </button>
      {failed && (
        <span className="heart-err" role="alert">
          {t('saveFailed')}
        </span>
      )}
    </>
  );
}
