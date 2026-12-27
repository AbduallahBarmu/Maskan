'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A sideways scrolling row that arrows can step through: which slide is in front, whether
 * there is anything to scroll to, and a way to the next or previous one. Past the last slide
 * comes the first, so neither arrow ever goes dead.
 */
export function useSlides<T extends HTMLElement>() {
  const track = useRef<T>(null);
  const [current, setCurrent] = useState(0);
  const [scrolls, setScrolls] = useState(true);

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const observer = new ResizeObserver(() => setScrolls(row.scrollWidth > row.clientWidth + 2));
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  /** Where each slide starts. Negative in right-to-left pages, as scrollLeft is there. */
  const starts = (row: T) => {
    const slides = [...row.children] as HTMLElement[];
    return slides.map((s) => s.offsetLeft - slides[0].offsetLeft);
  };

  const go = (step: 1 | -1) => {
    const row = track.current;
    if (!row) return;
    const at = starts(row);
    const end = row.scrollWidth - row.clientWidth;
    const place = (i: number) => Math.min(Math.abs(at[i]), end);
    // When several fit, the last ones share the end of the row: skip those that move nothing.
    let to = current + step;
    while (to in at && Math.abs(place(to) - place(current)) < 2) to += step;
    if (!(to in at)) to = step > 0 ? 0 : at.length - 1;
    row.scrollTo({ left: at[to] });
  };

  const onScroll = () => {
    const row = track.current;
    if (!row) return;
    const now = Math.abs(row.scrollLeft);
    const at = starts(row);
    if (now > 0 && now + row.clientWidth >= row.scrollWidth - 2) return setCurrent(at.length - 1);
    const distance = at.map((s) => Math.abs(Math.abs(s) - now));
    setCurrent(distance.indexOf(Math.min(...distance)));
  };

  return { track, current, scrolls, go, onScroll };
}
