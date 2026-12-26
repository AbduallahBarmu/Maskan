import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** One part of a long form: an icon, a heading and its fields (globals.css, .fm). */
export function FormGroup({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="fm-group">
      <h2 className="t2">
        <Icon name={icon} size={24} />
        {title}
      </h2>
      {children}
    </div>
  );
}

/** The shape of a two-column form while its page loads. */
export function FormSkeleton() {
  return <div className="fm skel" style={{ height: 640 }} />;
}
