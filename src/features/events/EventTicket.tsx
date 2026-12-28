'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { TearTicket } from '@/components/TearTicket';

/**
 * An event's ticket. Tearing it opens the event, as the link on it does; it never takes a place.
 * It lies flat on a computer and stands on a phone, where a flat one would be too small to read:
 * both are in the page and globals.css shows one, so nothing jumps while it loads.
 */
export function EventTicket({
  href,
  ...pieces
}: {
  href: string;
  art: ReactNode;
  stub: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const open = () => router.push(href);
  return (
    <>
      <TearTicket
        {...pieces}
        className="tt-flat"
        width={540}
        height={310}
        stubSize={150}
        onTear={open}
      />
      <TearTicket
        {...pieces}
        className="tt-tall"
        orientation="vertical"
        width={350}
        height={500}
        stubSize={110}
        rotate={2}
        onTear={open}
      />
    </>
  );
}
