import type { ReactNode } from 'react';

export type BadgeTone = 'default' | 'on' | 'proposal';

const toneClass: Record<BadgeTone, string> = {
  default: 'badge',
  on: 'badge badge-on',
  proposal: 'badge badge-prop',
};

/**
 * Small status pill: "Requested", "Ready", "Hosting mode".
 * The dashed `proposal` tone marks a rule that is still a proposal, not a decision.
 */
export function Badge({ tone = 'default', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={toneClass[tone]}>{children}</span>;
}
