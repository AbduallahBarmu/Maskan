/*
 * From Uiverse.io by adamgiebl - https://uiverse.io/adamgiebl/smart-moth-68
 * MIT License, Copyright (c) adamgiebl (Adam Giebl)
 */

/** A send button: on hover the paper plane takes off and the word flies out. */
export function FlyButton({ label }: { label: string }) {
  return (
    <button type="submit" className="btn-fly">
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
