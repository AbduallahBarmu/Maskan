'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

/** Shares the stay's address: the phone's own share sheet, or a copied link. */
export function ShareButton({ title }: { title: string }) {
  const t = useTranslations('listing');
  const [result, setResult] = useState<'linkCopied' | 'shareFailed' | null>(null);

  async function share() {
    // Without the dates or anything else in her address bar.
    const url = window.location.origin + window.location.pathname;
    setResult(null);
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // She closed the sheet. Anything else falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setResult('linkCopied');
    } catch {
      setResult('shareFailed');
    }
  }

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" onClick={share}>
        {t('share')}
      </button>
      <span role="status" className="small">
        {result && t(result)}
      </span>
    </>
  );
}
