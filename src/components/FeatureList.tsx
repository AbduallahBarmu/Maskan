import type { Feature } from '@/types/listing';
import { Icon } from './Icon';

export interface FeatureListProps {
  items: Feature[];
}

/** Two-column list of icons with a label, used for rooms, nearby places and rules. */
export function FeatureList({ items }: FeatureListProps) {
  return (
    <ul className="amen">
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
