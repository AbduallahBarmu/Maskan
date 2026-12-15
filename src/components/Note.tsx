import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface NoteProps {
  icon: IconName;
  tone?: 'gold' | 'teal';
  children: ReactNode;
}

/** A soft inline notice with a leading icon. */
export function Note({ icon, tone = 'gold', children }: NoteProps) {
  return (
    <div className={tone === 'teal' ? 'note teal' : 'note'}>
      <Icon name={icon} size={22} />
      <span>{children}</span>
    </div>
  );
}
