/*
 * From Uiverse.io by PriyanshuGupta28 - https://uiverse.io/PriyanshuGupta28/brave-mole-100
 * MIT License, Copyright (c) PriyanshuGupta28 (Priyanshu Gupta)
 *
 * The red one:
 * From Uiverse.io by cssbuttons-io - https://uiverse.io/cssbuttons-io/evil-monkey-41
 * MIT License, Copyright (c) cssbuttons-io (cssbuttons.io)
 */

import Link from 'next/link';

interface PushLook {
  label: string;
  /** Olive for the main thing to do, brown for the others, red to cancel or stop something. */
  color?: 'olive' | 'brown' | 'red';
  /** Lower, for a card or a row of buttons. */
  small?: boolean;
  /** As wide as its box. */
  full?: boolean;
}

function look({ color = 'olive', small, full }: PushLook) {
  return ['btn-push', color, small && 'small', full && 'full'].filter(Boolean).join(' ');
}

function Face({ label }: { label: string }) {
  return (
    <>
      <span className="btn-push-shadow" aria-hidden="true" />
      <span className="btn-push-edge" aria-hidden="true" />
      <span className="btn-push-front">{label}</span>
    </>
  );
}

/** A raised button that lifts on hover and goes down when pressed, to another page or place. */
export function PushLink({
  href,
  ariaLabel,
  ...props
}: PushLook & { href: string; ariaLabel?: string }) {
  const face = <Face label={props.label} />;
  // A place on this page needs no router.
  return href.startsWith('#') ? (
    <a className={look(props)} href={href}>
      {face}
    </a>
  ) : (
    <Link className={look(props)} href={href} aria-label={ariaLabel}>
      {face}
    </Link>
  );
}

/** The same button for an action on the page. */
export function PushButton({
  disabled,
  onClick,
  ...props
}: PushLook & { disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={look(props)} disabled={disabled} onClick={onClick}>
      <Face label={props.label} />
    </button>
  );
}
