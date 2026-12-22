'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { TextField } from '@/components/TextField';
import { appealAction, appealDecisionAction } from '@/server/actions/reports';
import type { AppealSubject } from '@/types/report';

const MAX = 2000;

/**
 * One appeal per decision; a different moderator answers. Without `about` it appeals her
 * hold or ban; with it, a rejected listing (host listing id), event or plan, or a removed
 * review.
 */
export function AppealForm({ about }: { about?: { kind: AppealSubject; id: string } }) {
  const t = useTranslations('report.standing');
  const tr = useTranslations('report');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!text.trim()) return setError(t('appealRequired'));
    if (text.length > MAX) return setError(t('appealTooLong'));
    setBusy(true);
    setError(null);
    try {
      const result = about
        ? await appealDecisionAction(about.kind, about.id, text)
        : await appealAction(text);
      if (result.ok || result.reason === 'already') setSent(true);
      else setError(result.reason === 'tooLong' ? t('appealTooLong') : tr('failed'));
    } catch {
      setError(tr('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p className="card" role="status">
        {t('appealSent')}
      </p>
    );
  }
  return (
    <section className="card">
      <h2 className="t2">{t(about ? 'appealDecisionTitle' : 'appealTitle')}</h2>
      <TextField
        multiline
        id="appeal"
        label={t('appealLabel')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={error ?? undefined}
      />
      <div>
        <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void send()}>
          {t('sendAppeal')}
        </button>
      </div>
    </section>
  );
}
