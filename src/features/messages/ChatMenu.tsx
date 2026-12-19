'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/Icon';

export interface ChatMenuItem {
  href: string;
  label: string;
  /** Report and Block are shown in red. */
  danger?: boolean;
}

/** The "…" button in the chat header: profile, report and block, as links to their pages. */
export function ChatMenu({ label, items }: { label: string; items: ChatMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  // Arrow keys, Home and End move between the items, as in any menu.
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const links = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = links.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'ArrowDown'
        ? (at + 1) % links.length
        : event.key === 'ArrowUp'
          ? (at - 1 + links.length) % links.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? links.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    links[next]?.focus();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icobtn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((was) => !was)}
      >
        <Icon name="more" size={22} />
      </button>
      {open && (
        <div ref={menu} id={id} role="menu" aria-label={label} className="mx-menu" onKeyDown={move}>
          {items.map((item) => (
            <Link
              key={item.href}
              role="menuitem"
              className={item.danger ? 'danger' : undefined}
              href={item.href}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
