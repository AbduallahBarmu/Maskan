/*
 * From Uiverse.io by boryanakrasteva - https://uiverse.io/boryanakrasteva/tiny-eagle-21
 * MIT License, Copyright (c) PriyanshuGupta28 (Priyanshu Gupta), boryanakrasteva (Boryana)
 */

import type { ComponentProps } from 'react';

/**
 * A square that gets a pen scribble when ticked. It goes inside a `.chk` label, before the words.
 * The real checkbox lies unseen on top, so the keyboard and screen readers use it as always.
 */
export function Checkbox(props: Omit<ComponentProps<'input'>, 'type' | 'className'>) {
  return (
    <span className="chk-box">
      <input {...props} type="checkbox" />
      <svg viewBox="0 0 95 95" aria-hidden="true">
        <rect x="30" y="20" width="50" height="50" />
        <path
          transform="translate(0,-952.36222)"
          d="m 56,963 c -102,122 6,9 7,9 17,-5 -66,69 -38,52 122,-77 -7,14 18,4 29,-11 45,-43 23,-4"
        />
      </svg>
    </span>
  );
}
