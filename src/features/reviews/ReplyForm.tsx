'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { FlyButton } from '@/components/FlyButton';
import { TextField } from '@/components/TextField';
import { REPLY_MAX_LENGTH } from '@/lib/review-rules';
import { replyAction } from '@/server/actions/reviews';

/** One public reply to a review about her. Opens on "Reply once". */
export function ReplyForm({ reviewId, authorName }: { reviewId: string; authorName: string }) {
  const t = useTranslations('reviews');
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return setError(t('replyRequired'));
    if (text.length > REPLY_MAX_LENGTH) return setError(t('replyTooLong'));
    setBusy(true);
    setError(null);
    try {
      const result = await replyAction(reviewId, text);
      if (!result.ok) {
        setError(
          result.reason === 'private'
            ? t('replyPrivate')
            : result.reason === 'tooLong'
              ? t('replyTooLong')
              : t('failed'),
        );
      }
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div>
        <button
          type="button"
          className="btn btn-line btn-sm"
          aria-label={`${t('reply')}: ${authorName}`}
          onClick={() => setOpen(true)}
        >
          {t('reply')}
        </button>
      </div>
    );
  }
  return (
    <form className="col-s" onSubmit={(e) => void post(e)} noValidate>
      <TextField
        multiline
        id={`reply-${reviewId}`}
        label={t('replyTitle')}
        hint={t('replyHint')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={error ?? undefined}
      />
      <div className="row">
        <FlyButton label={t('replyPost')} long disabled={busy} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
          {t('goBack')}
        </button>
      </div>
    </form>
  );
}
