/*
 * From Uiverse.io by elijahgummer - https://uiverse.io/elijahgummer/sweet-rabbit-5
 * MIT License, Copyright (c) elijahgummer (Elijah W Gummer)
 *
 * From Uiverse.io by mahiatlinux - https://uiverse.io/mahiatlinux/tricky-quail-34
 * MIT License, Copyright (c) elijahgummer (Elijah W Gummer), mahiatlinux (Maheswar Kumar)
 */

import Link from 'next/link';
import { Icon, type IconName } from './Icon';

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

/** The same key as a switch: it stays pushed down, in olive, while it is on. */
export function KeyToggle({
  icon,
  label,
  on,
  onPress,
}: {
  icon: IconName;
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <button type="button" className="btn-key toggle" aria-pressed={on} onClick={onPress}>
      <Icon name={icon} size={17} />
      {label}
    </button>
  );
}
