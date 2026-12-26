'use client';

import { Icon, type IconName } from './Icon';

/** One choice from a few, as chips that work like radio buttons. */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; icon?: IconName }>;
  value: T | undefined | null;
  onChange: (value: T) => void;
  error?: string;
}) {
  return (
    <div className="col-s" role="radiogroup" aria-label={label}>
      <span className="lbl">{label}</span>
      <div className="row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={value === option.value ? 'chip on' : 'chip'}
            onClick={() => onChange(option.value)}
          >
            {option.icon && <Icon name={option.icon} />}
            {option.label}
          </button>
        ))}
      </div>
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
