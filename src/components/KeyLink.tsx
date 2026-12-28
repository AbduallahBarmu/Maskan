/*
 * From Uiverse.io by elijahgummer - https://uiverse.io/elijahgummer/sweet-rabbit-5
 * MIT License, Copyright (c) elijahgummer (Elijah W Gummer)
 *
 * From Uiverse.io by mahiatlinux - https://uiverse.io/mahiatlinux/tricky-quail-34
 * MIT License, Copyright (c) elijahgummer (Elijah W Gummer), mahiatlinux (Maheswar Kumar)
 */

import Link from 'next/link';

/** A button like a thick key, pushed down when pressed. Olive for the main one, brown beside it. */
export function KeyLink({
  href,
  label,
  color,
}: {
  href: string;
  label: string;
  color: 'olive' | 'brown';
}) {
  return (
    <Link className={`btn-key ${color}`} href={href}>
      {label}
    </Link>
  );
}
