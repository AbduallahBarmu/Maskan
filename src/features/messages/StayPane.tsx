'use client';

import { useTranslations } from 'next-intl';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon, type IconName } from '@/components/Icon';

const PANE_ID = 'chat-side';
const PHONE = '(max-width: 700px)';
const WIDE = '(min-width: 1101px)';

const PaneContext = createContext<{ open: boolean; setOpen: (open: boolean) => void }>({
  open: false,
  setOpen: () => {},
});

/** Holds whether the stay pane is open, for the header button and the pane. Adds no markup. */
export function ChatPanes({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <PaneContext value={{ open, setOpen }}>{children}</PaneContext>;
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (change) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', change);
      return () => list.removeEventListener('change', change);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * "View stay" (or "Members" in a group chat). On a wide screen the pane is already there,
 * so it moves focus to it; on tablets it opens the drawer, on phones the bottom sheet.
 */
export function ViewStayButton({ label, icon }: { label: string; icon: IconName }) {
  const { setOpen } = useContext(PaneContext);
  return (
    <button
      type="button"
      className="btn btn-line stay"
      aria-label={label}
      aria-controls={PANE_ID}
      onClick={() => {
        if (window.matchMedia(WIDE).matches) {
          document.getElementById(PANE_ID)?.focus();
          return;
        }
        setOpen(true);
      }}
    >
      <Icon name={icon} />
      <span className="lbl">{label}</span>
    </button>
  );
}

/**
 * The right pane: beside the chat on wide screens, a drawer on tablets and the bottom
 * sheet on phones. The server renders what is in it.
 */
export function StayPane({
  label,
  title,
  children,
}: {
  /** Names the pane for screen readers, e.g. "Stay details". */
  label: string;
  /** The sheet's heading on phones. */
  title: string;
  children: ReactNode;
}) {
  const t = useTranslations('common');
  const { open, setOpen } = useContext(PaneContext);
  const phone = useMedia(PHONE);
  const close = useRef<HTMLButtonElement>(null);

  // The tablet drawer: focus goes to its close button, Escape closes it, and focus goes
  // back to where it was.
  useEffect(() => {
    if (!open || phone) return;
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      opener?.focus();
    };
  }, [open, phone, setOpen]);

  if (phone) {
    return (
      <BottomSheet open={open} onClose={() => setOpen(false)} title={title} closeLabel={t('close')}>
        <div className="mx-side-body in-sheet">{children}</div>
      </BottomSheet>
    );
  }

  return (
    <>
      {open && <div className="scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
      <aside
        id={PANE_ID}
        tabIndex={-1}
        className={open ? 'mx-side open' : 'mx-side'}
        aria-label={label}
      >
        <div className="drawer-head">
          <button
            ref={close}
            type="button"
            className="icobtn"
            aria-label={t('close')}
            onClick={() => setOpen(false)}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="mx-side-body">{children}</div>
      </aside>
    </>
  );
}
