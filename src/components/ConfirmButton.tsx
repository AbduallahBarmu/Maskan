'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { BottomSheet } from './BottomSheet';
import { PushButton } from './PushButton';

/**
 * A button that asks once before an action that others are told about, such as
 * cancelling a plan. The action revalidates the page, so the new state renders itself.
 */
export function ConfirmButton({
  label,
  title,
  body,
  confirmLabel,
  keepLabel,
  failedLabel,
  action,
  className = 'btn btn-ghost',
  confirmClassName = 'btn btn-teal',
  push = false,
}: {
  label: string;
  title: string;
  body?: string;
  confirmLabel: string;
  keepLabel: string;
  failedLabel: string;
  action: () => Promise<{ ok: boolean }>;
  className?: string;
  /** The look of the button in the question. */
  confirmClassName?: string;
  /** To cancel something: the red push button, here and in the question. */
  push?: boolean;
}) {
  const tc = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      setFailed(false);
      try {
        const result = await action();
        if (result.ok) setOpen(false);
        else setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  return (
    <>
      {push ? (
        <PushButton small color="red" label={label} onClick={() => setOpen(true)} />
      ) : (
        <button type="button" className={className} onClick={() => setOpen(true)}>
          {label}
        </button>
      )}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        closeLabel={tc('close')}
        footer={
          <div className="row">
            {push ? (
              <PushButton
                small
                color="red"
                label={confirmLabel}
                disabled={pending}
                onClick={confirm}
              />
            ) : (
              <button
                type="button"
                className={confirmClassName}
                disabled={pending}
                onClick={confirm}
              >
                {confirmLabel}
              </button>
            )}
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>
              {keepLabel}
            </button>
          </div>
        }
      >
        {body && <p>{body}</p>}
        {failed && (
          <div className="err" role="alert">
            {failedLabel}
          </div>
        )}
      </BottomSheet>
    </>
  );
}

/** A button that runs one action at once, with "sending" and error state. */
export function ActionButton({
  label,
  action,
  failedLabel,
  className = 'btn btn-line',
  ariaLabel,
}: {
  label: string;
  action: () => Promise<{ ok: boolean }>;
  failedLabel: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        aria-label={ariaLabel}
        onClick={() =>
          start(async () => {
            setFailed(false);
            try {
              if (!(await action()).ok) setFailed(true);
            } catch {
              setFailed(true);
            }
          })
        }
      >
        {label}
      </button>
      {failed && (
        <span className="err" role="alert">
          {failedLabel}
        </span>
      )}
    </>
  );
}
