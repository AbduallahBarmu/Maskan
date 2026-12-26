import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

interface Common {
  id: string;
  label: ReactNode;
  /** Help under the field. Replaced by the error when there is one. */
  hint?: ReactNode;
  error?: ReactNode;
  /** Drawn inside the field, at its start. */
  icon?: IconName;
}

type InputProps = Common & { multiline?: false } & InputHTMLAttributes<HTMLInputElement>;
type AreaProps = Common & { multiline: true } & TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Label, input and one line of help or error, wired up for screen readers. */
export function TextField(props: InputProps | AreaProps) {
  const { id, label, hint, error, icon } = props;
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
      ) : icon ? (
        <span className="fld-ic">
          <Icon name={icon} size={20} />
          <input {...controlProps(props)} {...a11y} />
        </span>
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
  const { id, label, hint, error, icon, multiline, ...rest } = props;
  void [id, label, hint, error, icon, multiline];
  return rest;
}
