'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Text for the close button, in the page language. */
  closeLabel: string;
  children: ReactNode;
  /** Sticky actions at the foot of the sheet. */
  footer?: ReactNode;
}

/**
 * A modal that slides up from the bottom on phones and sits centred on larger screens.
 * Built on <dialog>, so focus is trapped and Escape closes it.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
  footer,
}: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sheet-body">
        <div className="between">
          <h2 className="h3" id={titleId}>
            {title}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
        {children}
      </div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </dialog>
  );
}
