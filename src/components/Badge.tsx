import type { ReactNode } from 'react';

export type BadgeTone = 'default' | 'on';

const toneClass: Record<BadgeTone, string> = {
  default: 'badge',
  on: 'badge badge-on',
};

/** Small status pill: "Requested", "Ready", "Hosting mode". */
export function Badge({ tone = 'default', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={toneClass[tone]}>{children}</span>;
}
