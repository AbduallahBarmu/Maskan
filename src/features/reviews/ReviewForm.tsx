'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/TextField';
import { REVIEW_MAX_LENGTH, validateReview, type ReviewErrors } from '@/lib/review-rules';
import { routes } from '@/lib/routes';
import { deleteReviewAction, editReviewAction, submitReviewAction } from '@/server/actions/reviews';
import type { ReviewSubjectKind } from '@/types/review';

export interface ReviewFormProps {
  kind: ReviewSubjectKind;
  subjectId: string;
  aboutId: string;
  /** A stay asks "would you stay (or host her) again"; the guest or the host asks. */
  role?: 'guest' | 'host';
  twoWay: boolean;
  /** Editing her review: its id, current values and hours left. */
  existing?: { id: string; rating: number; again?: boolean; text: string; hoursLeft: number };
  /** The page title for a new review and for an edit. */
  headings: { new: string; edit: string };
  /** Who or what is reviewed, under the title. */
  header: ReactNode;
}

/** Rating, would-again for stays, a few words. Checked here first, then on the server. */
export function ReviewForm({
  kind,
  subjectId,
  aboutId,
  role,
  twoWay,
  existing,
  headings,
  header,
}: ReviewFormProps) {
  const t = useTranslations('reviews');
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [again, setAgain] = useState<boolean | null>(existing?.again ?? null);
  const [text, setText] = useState(existing?.text ?? '');
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const askAgain = kind === 'stay';
  // Saving refreshes the page with her review in it; the form stays in the mode it began in.
  const [editing] = useState(!!existing);

  useEffect(() => {
    if (saved) heading.current?.focus();
  }, [saved]);

  async function send() {
    const input = { rating, again, text };
    const found = validateReview(input, askAgain);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = existing
        ? await editReviewAction(existing.id, input)
        : await submitReviewAction(kind, subjectId, aboutId, input);
      if (result.ok) setSaved(true);
      else if (result.reason === 'invalid') setErrors(result.errors);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const title = <h1 className="d2">{editing ? headings.edit : headings.new}</h1>;

  if (saved) {
    return (
      <>
        {title}
        {header}
        <section className="card">
          <h2 className="t2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
            {editing ? t('editedTitle') : t('savedTitle')}
          </h2>
          {!editing && <p>{twoWay ? t('savedBody') : t('savedBodyOneWay')}</p>}
          <div>
            <Link className="btn btn-teal" href={routes.accountReviews}>
              {t('back')}
            </Link>
          </div>
        </section>
      </>
    );
  }

  const textError =
    errors.text === 'required'
      ? t('textRequired')
      : errors.text === 'tooLong' || text.length > REVIEW_MAX_LENGTH
        ? t('textTooLong')
        : errors.text === 'private'
          ? t('textPrivate')
          : undefined;

  return (
    <>
      {title}
      {header}
      <section className="card">
        {existing && <p className="hint">{t('hoursLeft', { count: existing.hoursLeft })}</p>}
        <div className="col-s" role="radiogroup" aria-label={t('rating')}>
          <span className="lbl">{t('rating')}</span>
          <div className="row">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                className={rating === n ? 'chip on' : 'chip'}
                onClick={() => {
                  setRating(n);
                  setErrors((e) => ({ ...e, rating: undefined }));
                }}
              >
                {n}
              </button>
            ))}
          </div>
          {errors.rating && (
            <div className="err" role="alert">
              {t('ratingRequired')}
            </div>
          )}
        </div>
        {askAgain && (
          <div
            className="col-s"
            role="radiogroup"
            aria-label={t(`againQuestion.${role ?? 'guest'}`)}
          >
            <span className="lbl">{t(`againQuestion.${role ?? 'guest'}`)}</span>
            <div className="row">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  role="radio"
                  aria-checked={again === value}
                  className={again === value ? 'chip on' : 'chip'}
                  onClick={() => {
                    setAgain(value);
                    setErrors((e) => ({ ...e, again: undefined }));
                  }}
                >
                  {value ? t('yes') : t('no')}
                </button>
              ))}
            </div>
            {errors.again && (
              <div className="err" role="alert">
                {t('againRequired')}
              </div>
            )}
          </div>
        )}
        <TextField
          multiline
          id="review-text"
          label={t('text')}
          hint={t('textHint')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={textError}
        />
        {failed && (
          <div className="err" role="alert">
            {t('failed')}
          </div>
        )}
        <div className="row">
          <button
            type="button"
            className="btn btn-teal"
            disabled={busy}
            onClick={() => void send()}
          >
            {existing ? t('save') : t('submit')}
          </button>
          <Link className="btn btn-line" href={routes.accountReviews}>
            {t('later')}
          </Link>
          {existing && (
            <ConfirmButton
              label={t('delete')}
              title={t('deleteTitle')}
              body={t('deleteBody')}
              confirmLabel={t('delete')}
              keepLabel={t('keep')}
              failedLabel={t('failed')}
              action={() => deleteReviewAction(existing.id)}
            />
          )}
        </div>
      </section>
    </>
  );
}
