'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ConfirmButton } from '@/components/ConfirmButton';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { ChoiceChips } from '@/components/ChoiceChips';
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

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      <form className="fm" onSubmit={(e) => void send(e)} noValidate>
        <FormSheet>
          <div className="fm-col">
            <ChoiceChips
              label={t('rating')}
              options={(['1', '2', '3', '4', '5'] as const).map((n) => ({ value: n, label: n }))}
              value={rating === null ? null : (String(rating) as '1')}
              onChange={(n) => {
                setRating(Number(n));
                setErrors((e) => ({ ...e, rating: undefined }));
              }}
              error={errors.rating && t('ratingRequired')}
            />
            {askAgain && (
              <ChoiceChips
                label={t(`againQuestion.${role ?? 'guest'}`)}
                options={[
                  { value: 'yes', label: t('yes') },
                  { value: 'no', label: t('no') },
                ]}
                value={again === null ? null : again ? 'yes' : 'no'}
                onChange={(value) => {
                  setAgain(value === 'yes');
                  setErrors((e) => ({ ...e, again: undefined }));
                }}
                error={errors.again && t('againRequired')}
              />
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
            {existing && (
              <div>
                <ConfirmButton
                  label={t('delete')}
                  title={t('deleteTitle')}
                  body={t('deleteBody')}
                  confirmLabel={t('delete')}
                  keepLabel={t('keep')}
                  failedLabel={t('failed')}
                  className="btn btn-danger"
                  confirmClassName="btn btn-danger"
                  action={() => deleteReviewAction(existing.id)}
                />
              </div>
            )}
          </div>
          <FormFoot
            note={existing && t('hoursLeft', { count: existing.hoursLeft })}
            extra={
              failed && (
                <div className="err" role="alert">
                  {t('failed')}
                </div>
              )
            }
          >
            <Link className="btn btn-line" href={routes.accountReviews}>
              {t('later')}
            </Link>
            {existing ? (
              <button type="submit" className="btn btn-teal" disabled={busy}>
                {t('save')}
              </button>
            ) : (
              <FlyButton label={t('submit')} long disabled={busy} />
            )}
          </FormFoot>
        </FormSheet>
      </form>
    </>
  );
}
