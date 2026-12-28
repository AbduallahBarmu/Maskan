'use client';

/*
 * The bookmark:
 * From Uiverse.io by LeonKohli - https://uiverse.io/LeonKohli/average-impala-100
 * MIT License, Copyright (c) LeonKohli (Leon Kohli)
 */

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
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

/** The bookmark on a stay: saves it to her account, or takes a visitor to sign in. */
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
        className="btn-mark"
        aria-pressed={saved}
        aria-label={t('save', { name: hostName })}
        aria-busy={pending || undefined}
        onClick={onClick}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path className="btn-mark-back" d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          <path className="btn-mark-tick" d="M8 11l3 3 5-5" />
        </svg>
      </button>
      {failed && (
        <span className="btn-mark-err" role="alert">
          {t('saveFailed')}
        </span>
      )}
    </>
  );
}
