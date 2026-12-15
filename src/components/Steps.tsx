export interface StepsProps {
  /** 1-based step she is on. */
  current: number;
  total: number;
  /** "Step 2 of 6", in the page language. */
  label: string;
}

/** Thin progress bar with a caption, as in the listing and sign-up flows. */
export function Steps({ current, total, label }: StepsProps) {
  return (
    <div className="col-s">
      <ol className="steps" aria-label={label}>
        {Array.from({ length: total }, (_, i) => (
          <li
            key={i}
            className={i < current ? 'on' : undefined}
            aria-current={i === current - 1 ? 'step' : undefined}
          />
        ))}
      </ol>
      <span className="cap" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}
