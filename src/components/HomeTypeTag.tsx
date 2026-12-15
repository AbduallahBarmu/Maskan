import { Icon } from './Icon';

export interface HomeTypeTagProps {
  /** "Fully women-only home" or "Women-only when scheduled", in the page language. */
  label: string;
  /** White tag over a photo instead of the teal tag with a shield. */
  overPhoto?: boolean;
}

export function HomeTypeTag({ label, overPhoto = false }: HomeTypeTagProps) {
  if (overPhoto) return <span className="tag tag-white">{label}</span>;
  return (
    <span className="tag tag-teal">
      <Icon name="shield" size={14} />
      {label}
    </span>
  );
}
