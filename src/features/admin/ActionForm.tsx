'use client';

import { useTranslations } from 'next-intl';
import { useActionState, type ReactNode } from 'react';
import type { FormState } from '@/server/actions/admin';

/**
 * A console form: sends to a server action, then shows its error or what was done.
 * Buttons inside are disabled while it is sending. Hidden fields carry the ids.
 */
export function ActionForm({
  action,
  hidden = {},
  children,
  className,
  label,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  hidden?: Record<string, string | undefined>;
  children: ReactNode;
  className?: string;
  /** Names the form for screen readers. */
  label?: string;
}) {
  const t = useTranslations('admin');
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className={className} aria-label={label} noValidate>
      {Object.entries(hidden).map(([name, value]) =>
        value === undefined ? null : <input key={name} type="hidden" name={name} value={value} />,
      )}
      <fieldset
        disabled={pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
        className="col"
      >
        {children}
      </fieldset>
      {state.error && (
        <p className="err" role="alert">
          {t.has(`errors.${state.error}` as never)
            ? t(`errors.${state.error}` as 'errors.invalid')
            : t('errors.failed')}
        </p>
      )}
      {state.done && !state.error && (
        <p className="note teal" role="status">
          {t.has(`done.${state.done}` as never)
            ? t(`done.${state.done}` as 'done.saved')
            : t('done.saved')}
        </p>
      )}
    </form>
  );
}
