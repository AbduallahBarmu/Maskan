import { Star8 } from './Icon';

export function GoldDivider({ short = false }: { short?: boolean }) {
  return (
    <div className={short ? 'gdiv short' : 'gdiv'} aria-hidden="true">
      <Star8 />
    </div>
  );
}
