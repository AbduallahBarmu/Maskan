'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/** "Your trusted contacts were told." A short confirmation that reads itself out. */
export function Toast({ message }: { message: string | null }) {
  return (
    <div role="status" aria-live="polite">
      {message && (
        <div className="toast">
          <i>
            <Icon name="check" size={14} />
          </i>
          <span>{message}</span>
        </div>
      )}
    </div>
  );
}

/** Shows a toast for a few seconds. `show` replaces any toast already showing. */
export function useToast(durationMs = 4000) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback(
    (next: string) => {
      clearTimeout(timer.current);
      setMessage(next);
      timer.current = setTimeout(() => setMessage(null), durationMs);
    },
    [durationMs],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  return { message, show };
}
