import type { HomeType } from '@/types/listing';
import { Icon } from './Icon';

export interface HomeTypeTagProps {
  homeType: HomeType;
  /** Labels in the page language. */
  labels: Record<HomeType, string>;
  /** White tag over a photo instead of the teal tag with a shield. */
  overPhoto?: boolean;
}

export function HomeTypeTag({ homeType, labels, overPhoto = false }: HomeTypeTagProps) {
  if (overPhoto) return <span className="tag tag-white">{labels[homeType]}</span>;
  return (
    <span className="tag tag-teal">
      <Icon name="shield" size={14} />
      {labels[homeType]}
    </span>
  );
}
