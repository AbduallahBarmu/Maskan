import type { EventCategory } from '@/types/event';

/** A tea glass, drawn from its base at 0,0. */
function TeaGlass({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="2" rx="58" ry="11" className="c-cream" />
      <ellipse cx="0" cy="0" rx="34" ry="5" className="c-shade" />
      <path
        d="M-30 -108 C-30 -84 -18 -72 -18 -56 C-18 -38 -30 -30 -24 -4 H24 C30 -30 18 -38 18 -56 C18 -72 30 -84 30 -108 Z"
        className="c-cream"
      />
      <path
        d="M-26 -88 C-23 -74 -13 -68 -13 -56 C-13 -38 -24 -30 -20 -9 H20 C24 -30 13 -38 13 -56 C13 -68 23 -74 26 -88 Z"
        className="c-red"
      />
    </g>
  );
}

const star = (r: number) =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const d = i % 2 ? r * 0.765 : r;
    return `${(d * Math.sin(a)).toFixed(1)} ${(-d * Math.cos(a)).toFixed(1)}`;
  }).join(' ');

/** One scene for each kind of event. The bottom edge is the color the poster's text sits on. */
const scenes: Record<EventCategory, React.ReactNode> = {
  walk: (
    <>
      <circle cx="205" cy="150" r="62" className="c-sun" />
      <path d="M0 190 C60 140 120 150 180 185 S280 200 320 165 V300 H0 Z" className="c-hill" />
      <path d="M0 235 C70 195 150 200 210 228 S290 240 320 222 V300 H0 Z" className="c-ground" />
      <path
        d="M196 222 C150 232 236 246 188 258 C140 270 120 278 104 300 H178 C190 280 232 272 236 256 C240 240 190 236 206 224 Z"
        className="c-cream"
      />
      <g className="c-dark">
        <path d="M52 236 C38 196 44 150 52 128 C60 150 66 196 52 236 Z" />
        <path d="M80 240 C69 208 73 176 80 158 C87 176 91 208 80 240 Z" />
        <path d="M284 238 C273 204 277 170 284 150 C291 170 295 204 284 238 Z" />
      </g>
    </>
  ),
  study: (
    <>
      <g className="l-gold">
        <path d="M100 196 A60 60 0 0 1 220 196" />
        <path d="M76 196 A84 84 0 0 1 244 196" />
        <path d="M52 196 A108 108 0 0 1 268 196" />
      </g>
      <rect x="0" y="262" width="320" height="38" className="c-ground" />
      <path d="M34 244 L160 262 L286 244 V256 L160 274 L34 256 Z" className="c-red" />
      <path
        d="M160 254 C126 226 82 222 40 232 V148 C82 138 126 144 160 170 Z"
        className="c-cream"
      />
      <path
        d="M160 254 C194 226 238 222 280 232 V148 C238 138 194 144 160 170 Z"
        className="c-shade"
      />
      <g className="l-ink">
        <path d="M62 168 C90 164 116 170 138 184 M62 188 C90 184 116 190 138 204 M62 208 C84 205 102 208 118 216" />
        <path d="M258 168 C230 164 204 170 182 184 M258 188 C230 184 204 190 182 204 M258 208 C236 205 218 208 202 216" />
      </g>
    </>
  ),
  craft: (
    <>
      <g transform="translate(160 184)">
        <polygon points={star(112)} className="c-rust" />
        <polygon points={star(90)} className="c-gold" />
        <polygon points={star(71)} className="c-ground" />
        <polygon points={star(54)} className="c-cream" />
        <polygon points={star(33)} className="c-red" />
        <polygon points={star(14)} className="c-gold" />
      </g>
      <g className="c-olive">
        <polygon points={star(44)} transform="translate(8 292)" />
        <polygon points={star(44)} transform="translate(312 292)" />
      </g>
    </>
  ),
  social: (
    <>
      <path
        d="M36 300 V182 C36 116 96 92 160 60 C224 92 284 116 284 182 V300 Z"
        className="c-sand"
      />
      <rect x="0" y="246" width="320" height="54" className="c-ground" />
      <TeaGlass x={112} y={256} scale={1.05} />
      <TeaGlass x={218} y={270} scale={1.05} />
    </>
  ),
};

/**
 * The event's colors, on its poster or its ticket. Walks that start before 15:00 get a daytime
 * sky, later ones a sunset.
 */
export function posterClass(
  event: { category: EventCategory; startTime: string },
  shape: 'poster' | 'ev-ticket' = 'poster',
): string {
  const day = event.category === 'walk' && event.startTime < '15:00';
  return `${shape} po-${event.category}${day ? ' po-daytime' : ''}`;
}

/**
 * The drawing on an event's poster. Events have no photos, so the picture comes from what
 * kind of event it is. Decorative only; the colors are tokens (globals.css, .poster).
 * `wide` leaves out the empty sky, for the wide picture on a ticket.
 */
export function PosterArt({ category, wide }: { category: EventCategory; wide?: boolean }) {
  return (
    <svg
      className="po-art"
      viewBox={wide ? '0 60 320 240' : '0 0 320 300'}
      preserveAspectRatio={wide ? 'xMidYMid slice' : 'xMidYMax slice'}
      aria-hidden="true"
      focusable="false"
    >
      {scenes[category]}
    </svg>
  );
}
