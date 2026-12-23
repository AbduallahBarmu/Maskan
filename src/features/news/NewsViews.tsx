import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';

/** One piece of news, on the News tab and in the staff's preview. */
export function NewsEntry({
  title,
  body,
  when,
  unread,
}: {
  title: string;
  body: string;
  when: string;
  unread: boolean;
}) {
  return (
    <div className="acc-todo acc-notice">
      <span className={unread ? 'acc-ic' : 'acc-ic teal'}>
        <Icon name="bell" size={20} />
      </span>
      <span className="acc-txt">
        <b>{title}</b>
        <span className="acc-words">{body}</span>
        <span className="small muted">{when}</span>
      </span>
    </div>
  );
}

/** Important news on Home, and in the staff's preview. */
export function NewsBannerView({
  label,
  title,
  body,
  children,
}: {
  label: string;
  title: string;
  body: string;
  /** Read it, close it. */
  children: ReactNode;
}) {
  return (
    <section className="card newsb" aria-label={label}>
      <span className="acc-ic">
        <Icon name="bell" size={20} />
      </span>
      <div className="col-s">
        <span className="small muted">{label}</span>
        <p className="strong">{title}</p>
        <p className="newsb-body">{body}</p>
      </div>
      <div className="row">{children}</div>
    </section>
  );
}
