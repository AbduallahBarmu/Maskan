import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Pattern } from './Pattern';

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  body?: ReactNode;
  /** Buttons or links, laid out in a centred row. */
  actions?: ReactNode;
  /** Live text under the actions, such as "We will tell you". */
  status?: ReactNode;
  /** Heading level: h1 when it is the whole page, h2 inside one. */
  headingLevel?: 1 | 2;
}

/** Ivory panel with the star pattern for "nothing here yet" and "not built yet". */
export function EmptyState({
  icon = 'moon',
  title,
  body,
  actions,
  status,
  headingLevel = 2,
}: EmptyStateProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="panel ivory narrow center">
      <Pattern fade />
      <div className="col center" style={{ gap: 14 }}>
        <span style={{ color: 'var(--accent-ink)' }}>
          <Icon name={icon} size={44} />
        </span>
        <Heading className="h3">{title}</Heading>
        {body && <p className="meta">{body}</p>}
        {actions && (
          <div className="row" style={{ justifyContent: 'center' }}>
            {actions}
          </div>
        )}
        {status !== undefined && (
          <p className="small" role="status">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
