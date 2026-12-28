import type { ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * The strip that ends every form (globals.css, .fm-foot): a word about what happens next on
 * one side, the buttons on the other. The main button comes last: olive, or a
 * FlyButton when the form is sent to someone.
 */
export function FormFoot({
  note,
  children,
  extra,
}: {
  note?: ReactNode;
  /** Under the note: what went wrong, or that it was saved. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="fm-foot">
      <div className="fm-say">
        {note && (
          <p className="fm-note">
            <Icon name="shield" size={20} />
            <span>{note}</span>
          </p>
        )}
        {extra}
      </div>
      <div className="fm-acts">{children}</div>
    </div>
  );
}
