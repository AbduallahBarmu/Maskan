import type { VerificationTier } from '@/types/listing';
import { Icon } from './Icon';

export interface VerifiedBadgeProps {
  label: string;
  detail?: string;
  tier?: VerificationTier;
}

/** The "Verified · Checked 12 Nov" pill. Trusted is gold, pending is grey. */
export function VerifiedBadge({ label, detail, tier = 'verified' }: VerifiedBadgeProps) {
  const className = tier === 'verified' ? 'ver' : `ver ${tier}`;
  return (
    <span className={className}>
      <i>
        <Icon name="check" size={14} />
      </i>
      {label}
      {detail && <span>· {detail}</span>}
    </span>
  );
}
