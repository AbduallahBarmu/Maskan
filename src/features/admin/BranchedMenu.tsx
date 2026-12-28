'use client';

/*
 * BranchedMenu, from React Bits by David Haz - https://reactbits.dev
 * MIT + Commons Clause License, Copyright (c) David Haz
 *
 * Changed for Maskan: rows are links, the page she is on decides which one is active, the
 * site's icons and colors, and counts of what waits. It moves for "reduce motion" too, as all
 * our buttons do: the owner's choice.
 */

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';

interface Leaf {
  key: string;
  label: string;
  href: string;
  icon: ReactNode;
  active: boolean;
  count?: { n: number; urgent?: boolean; label: string };
}

/** A row on its own, or a section that folds. */
export type BranchedMenuItem =
  Leaf | { key: string; label: string; children: Leaf[]; count?: Leaf['count'] };

// The tree is drawn in px. globals.css (.bm-item) uses the same row height, padding and indent.
const ROW = 32;
const PAD = 6;
const INDENT = 32;
const TRUNK = 10;
const RADIUS = 10;
const END = INDENT - 8;
const MARKER = 16;

const rowY = (k: number) => PAD + k * ROW + ROW / 2;
const turn = (k: number) =>
  `V ${rowY(k) - RADIUS} A ${RADIUS} ${RADIUS} 0 0 0 ${TRUNK + RADIUS} ${rowY(k)} H ${END}`;
const reachLength = (k: number) =>
  rowY(k) - RADIUS + (Math.PI * RADIUS) / 2 + (END - TRUNK - RADIUS);

function Count({ count }: { count: Leaf['count'] }) {
  return count?.n ? (
    <span className={count.urgent ? 'cnt urg' : 'cnt'} aria-label={count.label}>
      {count.n}
    </span>
  ) : null;
}

function Row({ item, className }: { item: Leaf; className: string }) {
  return (
    <Link href={item.href} className={className} aria-current={item.active ? 'page' : undefined}>
      {item.icon}
      <span className="bm-label">{item.label}</span>
      <Count count={item.count} />
    </Link>
  );
}

/** A menu whose sections branch from a line. The line to the page she is on draws itself. */
export function BranchedMenu({ items }: { items: BranchedMenuItem[] }) {
  const current = items.findIndex((it) =>
    'children' in it ? it.children.some((kid) => kid.active) : it.active,
  );
  // All start open: the counts are what staff come for.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(current);
  if (shown !== current) {
    // She went to another section, maybe from a link on the page: show where she is.
    setShown(current);
    setFolded(new Set([...folded].filter((key) => key !== items[current]?.key)));
  }
  const menuRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const marker = markerRef.current;
    if (!menu || !marker) return;
    const place = (glide: boolean) => {
      const head = menu.querySelectorAll<HTMLElement>('.bm-head')[current];
      marker.toggleAttribute('data-on', !!head);
      if (!head) return;
      if (!glide) marker.style.transition = 'none';
      marker.style.top = `${head.offsetTop + (head.offsetHeight - MARKER) / 2}px`;
      if (!glide) {
        void marker.offsetHeight;
        marker.style.transition = '';
      }
    };
    place(true);
    // Follows its section while one above it folds.
    let first = true;
    const ro = new ResizeObserver(() => {
      if (!first) place(false);
      first = false;
    });
    ro.observe(menu);
    return () => ro.disconnect();
  }, [current]);

  const toggle = (key: string) => {
    const next = new Set(folded);
    if (!next.delete(key)) next.add(key);
    setFolded(next);
  };

  return (
    <div className="bm" ref={menuRef}>
      <span className="bm-marker" ref={markerRef} aria-hidden="true" />
      {items.map((item) => {
        if (!('children' in item)) return <Row key={item.key} item={item} className="bm-head" />;
        const kids = item.children;
        const open = !folded.has(item.key);
        const height = PAD * 2 + kids.length * ROW;
        return (
          <div key={item.key} className="bm-section" data-open={open || undefined}>
            <button
              type="button"
              className="bm-head"
              aria-expanded={open}
              aria-controls={`menu-${item.key}`}
              onClick={() => toggle(item.key)}
            >
              <span id={`menu-${item.key}-name`}>{item.label}</span>
              {!open && <Count count={item.count} />}
              <span className="bm-chevron">
                <Icon name="chevron" size={16} />
              </span>
            </button>
            <div
              className="bm-body"
              id={`menu-${item.key}`}
              role="group"
              aria-labelledby={`menu-${item.key}-name`}
            >
              <div className="bm-tree">
                <svg className="bm-lines" width={INDENT} height={height} aria-hidden="true">
                  <path
                    className="bm-base"
                    d={`M ${TRUNK} 0 V ${rowY(kids.length - 1) - RADIUS}`}
                  />
                  {kids.map((kid, k) => (
                    <path
                      key={kid.key}
                      className="bm-base"
                      d={`M ${TRUNK} ${rowY(k) - RADIUS} ${turn(k)}`}
                    />
                  ))}
                  {kids.map((kid, k) => (
                    <path
                      key={kid.key}
                      className="bm-reach"
                      d={`M ${TRUNK} 0 ${turn(k)}`}
                      style={{
                        strokeDasharray: reachLength(k),
                        strokeDashoffset: kid.active ? 0 : reachLength(k),
                      }}
                    />
                  ))}
                </svg>
                {kids.map((kid) => (
                  <Row key={kid.key} item={kid} className="bm-item" />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
