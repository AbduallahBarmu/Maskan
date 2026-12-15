import { Icon, type IconName } from '@/components/Icon';

/** Icon-and-sentence list from the design (`.facts`), one or two columns. */
export function Facts({
  items,
  single = false,
}: {
  items: ReadonlyArray<{ icon: IconName; text: string }>;
  single?: boolean;
}) {
  return (
    <ul className="facts" style={single ? { gridTemplateColumns: 'minmax(0,1fr)' } : undefined}>
      {items.map((item) => (
        <li key={item.text} className="fact">
          <i>
            <Icon name={item.icon} size={18} />
          </i>
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}
