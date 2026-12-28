import type { ReactNode } from 'react';

/** Line icons from the design: 24px grid, 1.75 stroke, round caps. */
const paths = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  shield: (
    <>
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  chat: (
    <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
  ),
  mosque: (
    <>
      <path d="M4 21V12M20 21V12M7 21v-6a5 5 0 0 1 10 0v6M3 21h18" />
      <path d="M12 6v4M4 12V8M20 12V8" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  map: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1-4 4.5-6 8-6s7 2 8 6" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8M9.5 10h4M9.5 14h4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  flag: <path d="M6 21V4h11l-2 4 2 4H6" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  pin: (
    <>
      <path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  bookmark: <path d="M6 4h12v16l-6-4.5L6 20z" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 3 2.5 14 0 17M12 3.5c-2.5 3-2.5 14 0 17" />
    </>
  ),
  tram: (
    <>
      <rect x="6" y="4" width="12" height="13" rx="3" />
      <path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4" />
    </>
  ),
  wifi: (
    <>
      <path d="M4 9a12 12 0 0 1 16 0M7 12.5a7.5 7.5 0 0 1 10 0M10 16a3 3 0 0 1 4 0" />
      <circle cx="12" cy="19" r=".8" />
    </>
  ),
  bowl: (
    <>
      <path d="M4 11h16a8 8 0 0 1-16 0z" />
      <path d="M9 7c0-1.5 1-2 1-3M14 7c0-1.5 1-2 1-3" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3.5" />
      <path d="M3 20c.7-3.5 3-5 6-5s5.3 1.5 6 5" />
      <path d="M16 5.5a3 3 0 0 1 0 6M18 15c1.6.6 2.6 2 3 5" />
    </>
  ),
  washer: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <circle cx="12" cy="13" r="4" />
      <path d="M8 6h1" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  door: (
    <>
      <path d="M6 21V4h12v17M3 21h18" />
      <circle cx="14.5" cy="12.5" r=".8" />
    </>
  ),
  noSmoking: <path d="M4 15h11v3H4zM18 15v3M5 5l14 14" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  bed: (
    <>
      <path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6" />
      <circle cx="7" cy="11.5" r="1.75" />
    </>
  ),
  paw: (
    <>
      <path d="M12 13c-2.5 0-5 2.6-5 4.6 0 1.4 1.1 2.4 2.5 2.4.9 0 1.6-.5 2.5-.5s1.6.5 2.5.5c1.4 0 2.5-1 2.5-2.4 0-2-2.5-4.6-5-4.6z" />
      <circle cx="6" cy="10" r="1.6" />
      <circle cx="9.5" cy="6.5" r="1.6" />
      <circle cx="14.5" cy="6.5" r="1.6" />
      <circle cx="18" cy="10" r="1.6" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  star: <path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" />,
  send: (
    <>
      <path d="M4 12l16-8-6 16-2.5-6.5z" />
      <path d="M11.5 13.5L20 4" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  idcard: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="12" r="2.5" />
      <path d="M14 10h4M14 14h4" />
    </>
  ),
  chevron: <path d="M9 6l6 6-6 6" />,
  signout: (
    <>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M10 16l-4-4 4-4M6 12h10" />
    </>
  ),
  plane: (
    <path d="M12 2.5c1.1 0 1.75 1.2 1.75 3V9.5l7.25 4.5v2l-7.25-2.25V18l2.25 1.75v1.75L12 20.5l-4 1V19.75L10.25 18v-4.25L3 16v-2l7.25-4.5V5.5c0-1.8.65-3 1.75-3z" />
  ),
  bus: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M3 11.5h18M9 5v6.5M15 5v6.5" />
      <circle cx="7.5" cy="18" r="1.75" />
      <circle cx="16.5" cy="18" r="1.75" />
    </>
  ),
  train: (
    <>
      <path d="M6 16V8a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 16z" />
      <path d="M6 11.5h12M8.5 17.5L6 21.5M15.5 17.5l2.5 4M7.5 19.5h9" />
      <circle cx="9" cy="14.5" r=".6" />
      <circle cx="15" cy="14.5" r=".6" />
    </>
  ),
  car: (
    <>
      <path d="M4 16.5v-4l2-5A1.5 1.5 0 0 1 7.4 6.5h9.2A1.5 1.5 0 0 1 18 7.5l2 5v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M4 12.5h16M6 17.5v2M18 17.5v2M7.5 15h1.5M15 15h1.5" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.75" />
      <path d="M3 17l5-4.5 4 3.5 4.5-5 4.5 4.5" />
    </>
  ),
  walk: (
    <>
      <circle cx="13" cy="4.5" r="1.75" />
      <path d="M12 9l-1 5.5 3.5 2.5 1 4M11 14.5L9.5 18 7 21M12 9l-3 1.5L8 14M12 9l2.5 2.5L18 12.5" />
    </>
  ),
  book: (
    <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13" />
  ),
  cup: (
    <>
      <path d="M5 9h12v5a6 6 0 0 1-12 0z" />
      <path d="M17 10.5h1.5a2.5 2.5 0 0 1 0 5H16.6M4 21.5h14M9 3v2.5M13 3v2.5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
}

export function Icon({ name, size = 18, strokeWidth }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? (name === 'check' ? 2.5 : 1.75)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/** The gold eight-point star used in dividers. */
export function Star8({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2l2.4 3.9 4.6-1-1 4.6L22 12l-3.9 2.4 1 4.6-4.6-1L12 22l-2.4-3.9-4.6 1 1-4.6L2 12l3.9-2.4-1-4.6 4.6 1z"
      />
    </svg>
  );
}
