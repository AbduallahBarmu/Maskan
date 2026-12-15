import type { Feature } from '@/types/listing';
import { Icon } from './Icon';

export interface FeatureListProps {
  items: Feature[];
  tone?: 'teal' | 'gold';
}

/** Two-column list of icon tiles with a label, used for rooms, nearby places and rules. */
export function FeatureList({ items, tone = 'teal' }: FeatureListProps) {
  return (
    <ul className={tone === 'gold' ? 'amen gold' : 'amen'}>
      {items.map((item) => (
        <li key={item.label}>
          <i>
            <Icon name={item.icon} size={22} />
          </i>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
