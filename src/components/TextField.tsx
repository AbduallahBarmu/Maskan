import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

interface Common {
  id: string;
  label: ReactNode;
  /** Help under the field. Replaced by the error when there is one. */
  hint?: ReactNode;
  error?: ReactNode;
}

type InputProps = Common & { multiline?: false } & InputHTMLAttributes<HTMLInputElement>;
type AreaProps = Common & { multiline: true } & TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Label, input and one line of help or error, wired up for screen readers. */
export function TextField(props: InputProps | AreaProps) {
  const { id, label, hint, error } = props;
  const noteId = hint || error ? `${id}-n` : undefined;
  const a11y = {
    id,
    'aria-describedby': noteId,
    'aria-invalid': error ? true : undefined,
  } as const;

  return (
    <div className={error ? 'fld bad' : 'fld'}>
      <label htmlFor={id}>{label}</label>
      {props.multiline ? (
        <textarea {...controlProps(props)} {...a11y} />
      ) : (
        <input {...controlProps(props)} {...a11y} />
      )}
      {error ? (
        <div className="err" id={noteId}>
          {error}
        </div>
      ) : (
        hint && (
          <div className="hint" id={noteId}>
            {hint}
          </div>
        )
      )}
    </div>
  );
}

/** The props that belong on the input or textarea itself. */
function controlProps<P extends Common & { multiline?: boolean }>(props: P) {
  const { id, label, hint, error, multiline, ...rest } = props;
  void [id, label, hint, error, multiline];
  return rest;
}
