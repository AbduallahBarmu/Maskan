import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { routes } from '@/lib/routes';
import type { ReviewView } from '@/server/services/reviews';

/** A published review: who, about what, the rating, the words and any reply. */
export async function ReviewCard({
  view,
  actions,
  reportable = true,
}: {
  view: ReviewView;
  /** Reply or edit controls, under the review. */
  actions?: ReactNode;
  /** Others may report a review; its writer does not. */
  reportable?: boolean;
}) {
  const t = await getTranslations('reviews');
  const { review } = view;
  return (
    <article className="card col-s" aria-label={view.authorName}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Avatar name={view.authorName} verified />
        <div className="col-s" style={{ gap: 0 }}>
          <span className="strong">{view.authorName}</span>
          <span className="muted">{view.title}</span>
        </div>
      </div>
      <p className="strong">
        {t('of5', { rating: review.rating })}
        {review.again !== undefined && (
          <span className="muted">
            {' '}
            · {t(`again.${view.authorRole ?? 'guest'}.${review.again ? 'yes' : 'no'}`)}
          </span>
        )}
      </p>
      <p>{review.text}</p>
      {review.reply && (
        <div className="panel ivory col-s">
          <span className="lbl">{t('replyFrom', { name: view.aboutName })}</span>
          <p>{review.reply.text}</p>
        </div>
      )}
      {actions}
      {reportable && (
        <Link className="quiet link" href={routes.report({ kind: 'review', id: review.id })}>
          {t('report')}
        </Link>
      )}
    </article>
  );
}
