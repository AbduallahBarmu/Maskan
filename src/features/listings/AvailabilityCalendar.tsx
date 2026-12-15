export interface AvailabilityCalendarProps {
  /** First free day, ISO date. The calendar shows its month. */
  availableFrom: string;
  /** Days before this many days ahead of `availableFrom` show as taken. */
  takenBefore?: number;
  weekdays: string[];
  label: string;
}

/**
 * Month grid: days before the free date are crossed out as taken, the few days
 * just before it are plain (not bookable yet), and free days are green.
 */
export function AvailabilityCalendar({
  availableFrom,
  takenBefore = 3,
  weekdays,
  label,
}: AvailabilityCalendarProps) {
  const from = new Date(`${availableFrom}T00:00:00`);
  const year = from.getFullYear();
  const month = from.getMonth();
  const firstDay = from.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday-first offset.
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;

  return (
    <div className="cal" aria-label={label}>
      {weekdays.map((day) => (
        <b key={day}>{day}</b>
      ))}
      {Array.from({ length: offset }, (_, i) => (
        <i key={`gap-${i}`} />
      ))}
      {Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        const state = day >= firstDay ? 'on' : day < firstDay - takenBefore ? 'x' : undefined;
        return (
          <span key={day} className={state}>
            {day}
          </span>
        );
      })}
    </div>
  );
}
