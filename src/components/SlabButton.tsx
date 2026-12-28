/*
 * From Uiverse.io by satyamchaudharydev - https://uiverse.io/satyamchaudharydev/purple-rat-85
 * MIT License, Copyright (c) satyamchaudharydev (satyam)
 */

import Link from 'next/link';

/** Olive for the main thing to do, brown for the others, red to step back from something. */
export type SlabColor = 'olive' | 'brown' | 'red';

/** The class of a slab: a block standing on its own shadow, pushed down when pressed. */
export function slab(color: SlabColor): string {
  return `btn-slab ${color}`;
}

/** A slab that opens another page. */
export function SlabLink({
  href,
  label,
  color,
}: {
  href: string;
  label: string;
  color: SlabColor;
}) {
  return (
    <Link className={slab(color)} href={href}>
      {label}
    </Link>
  );
}
