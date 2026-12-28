/*
 * From Uiverse.io by adamgiebl - https://uiverse.io/adamgiebl/smart-moth-68
 * MIT License, Copyright (c) adamgiebl (Adam Giebl)
 */

import type { CSSProperties } from 'react';

/**
 * A send button: on hover the paper plane takes off and the word flies out. `long` is for a
 * label of a few words, so the plane still lands in the middle.
 */
export function FlyButton({
  label,
  long = false,
  disabled,
}: {
  label: string;
  long?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      className={long ? 'btn-fly btn-fly-long' : 'btn-fly'}
      // The longer the label, the further the plane flies to reach the middle.
      style={long ? ({ '--fly': `${0.2 + label.length * 0.235}em` } as CSSProperties) : undefined}
      disabled={disabled}
    >
      <span className="btn-fly-plane">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M1.946 9.315c-.522-.174-.527-.455.01-.634l19.087-6.362c.529-.176.832.12.684.638l-5.454 19.086c-.15.529-.455.547-.679.045L12 14l6-8-8 6-8.054-2.685z"
          />
        </svg>
      </span>
      <span className="btn-fly-label">{label}</span>
    </button>
  );
}
