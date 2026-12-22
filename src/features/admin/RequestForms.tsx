'use client';

import { useTranslations } from 'next-intl';
import { answerRequestAction, askAdminAction } from '@/server/actions/admin';
import type { StaffRequestKind } from '@/types/admin';
import { ActionForm } from './ActionForm';

const BAN = ['man', 'fraud', 'safety', 'repeated'] as const;
const HOLD = ['report', 'suspectedMan', 'fraud', 'rules'] as const;

/** A moderator asks an admin for a ban, a 30-day hold, or a look at a case. */
export function AskAdminForm({
  kind,
  memberId,
  caseId,
}: {
  kind: StaffRequestKind;
  memberId?: string;
  caseId?: string;
}) {
  const t = useTranslations('admin.requests');
  const tb = useTranslations('admin.ban.reasons');
  const th = useTranslations('admin.hold.reasons');
  return (
    <ActionForm
      action={askAdminAction}
      hidden={{ kind, memberId, case: caseId }}
      label={t(`ask.${kind}`)}
    >
      {kind !== 'case' && (
        <div className="fld">
          <label htmlFor={`ask-reason-${kind}`}>{t('reason')}</label>
          <select id={`ask-reason-${kind}`} name="reason" defaultValue="">
            <option value="" disabled>
              {t('choose')}
            </option>
            {kind === 'ban'
              ? BAN.map((r) => (
                  <option key={r} value={r}>
                    {tb(r)}
                  </option>
                ))
              : HOLD.map((r) => (
                  <option key={r} value={r}>
                    {th(r)}
                  </option>
                ))}
          </select>
        </div>
      )}
      <div className="fld">
        <label htmlFor={`ask-note-${kind}`}>{t('note')}</label>
        <textarea id={`ask-note-${kind}`} name="note" maxLength={1000} />
      </div>
      <button type="submit" className="btn btn-line">
        {t(`ask.${kind}`)}
      </button>
    </ActionForm>
  );
}

/** An admin refuses a request with a reason, or marks a case as handled. */
export function AnswerForm({ id, kind }: { id: string; kind: StaffRequestKind }) {
  const t = useTranslations('admin.requests');
  return (
    <details>
      <summary className="btn btn-line btn-sm">{t(kind === 'case' ? 'answer' : 'refuse')}</summary>
      <ActionForm action={answerRequestAction} hidden={{ id }} label={t('answer')}>
        <div className="fld">
          <label htmlFor={`answer-${id}`}>{t('why')}</label>
          <textarea id={`answer-${id}`} name="answer" maxLength={1000} />
        </div>
        <div className="row">
          {kind === 'case' && (
            <button type="submit" name="status" value="handled" className="btn btn-teal btn-sm">
              {t('handled')}
            </button>
          )}
          <button type="submit" name="status" value="refused" className="btn btn-line btn-sm">
            {t('refuse')}
          </button>
        </div>
      </ActionForm>
    </details>
  );
}
