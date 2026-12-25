/** Stylised city map behind area circles. It never shows real streets or addresses. */
export function MapArt() {
  return (
    <svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="600" height="800" fill="var(--map-land)" />
      <path
        d="M430 -40C360 160 480 300 390 440S300 640 350 860"
        fill="none"
        stroke="var(--map-water)"
        strokeWidth="110"
      />
      <path
        d="M-40 330C80 300 170 360 300 330"
        fill="none"
        stroke="var(--map-water)"
        strokeWidth="46"
      />
      <g fill="none" stroke="var(--map-road)" strokeWidth="9" strokeLinecap="round">
        <path d="M-20 200C140 170 220 260 360 220" />
        <path d="M-20 520C120 470 240 560 340 500" />
        <path d="M120 -20C170 220 90 480 190 820" />
        <path d="M500 90C540 260 520 470 640 560" />
      </g>
      <g fill="none" stroke="var(--map-road)" strokeWidth="3.5">
        <path d="M-20 120H620M-20 640H620M60 -20V820M260 -20V820" />
      </g>
      <g fill="var(--map-park)">
        <ellipse cx="90" cy="430" rx="50" ry="30" />
        <ellipse cx="520" cy="700" rx="60" ry="34" />
      </g>
    </svg>
  );
}
