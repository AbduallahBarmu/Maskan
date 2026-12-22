'use client';

import { useTranslations } from 'next-intl';
import { decideCaseAction, readChatAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** The case page's Decide panel. Hold and Ban open their own pages to confirm. */
export function DecidePanel({
  id,
  status,
  assignee,
  staff,
  meId,
  incident,
  canRemoveMessage,
  hasAccount,
  canBan,
  closed,
}: {
  id: string;
  status: string;
  assignee?: string;
  staff: Array<{ id: string; name: string }>;
  meId: string;
  incident: boolean;
  canRemoveMessage: boolean;
  hasAccount: boolean;
  /** Admins ban; a moderator asks for it on the same page. */
  canBan: boolean;
  closed: boolean;
}) {
  const t = useTranslations('admin.case');
  return (
    <ActionForm action={decideCaseAction} hidden={{ id }} label={t('decide')}>
      {!closed && (
        <>
          <div className="fld">
            <label htmlFor="case-status">{t('status')}</label>
            <select id="case-status" name="status" defaultValue={status}>
              <option value="investigating">{t('statuses.investigating')}</option>
              <option value="open">{t('statuses.open')}</option>
            </select>
          </div>
          <div className="fld">
            <label htmlFor="case-assignee">{t('assignedTo')}</label>
            <select id="case-assignee" name="assignee" defaultValue={assignee ?? ''}>
              <option value="">{t('nobody')}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id === meId ? t('you', { name: s.name }) : s.name}
                </option>
              ))}
            </select>
          </div>
          <label className="chk">
            <input type="checkbox" name="incident" defaultChecked={incident} disabled={incident} />
            <span>{t('incident')}</span>
          </label>
          <button type="submit" name="act" value="save" className="btn btn-line btn-full">
            {t('save')}
          </button>
        </>
      )}
      <div className="col-s" style={{ gap: 10 }}>
        {hasAccount && (
          <>
            <button type="submit" name="act" value="hold" className="btn btn-teal btn-full">
              {t('hold')}
            </button>
            <button type="submit" name="act" value="ban" className="btn btn-danger btn-full">
              {t(canBan ? 'ban' : 'askBan')}
            </button>
          </>
        )}
        {canRemoveMessage && (
          <button type="submit" name="act" value="removeMessage" className="btn btn-line btn-full">
            {t('removeMessage')}
          </button>
        )}
        {hasAccount && (
          <button type="submit" name="act" value="warn" className="btn btn-line btn-full">
            {t('warn')}
          </button>
        )}
        {!closed && (
          <>
            <button type="submit" name="act" value="resolve" className="btn btn-line btn-full">
              {t('resolve')}
            </button>
            <button type="submit" name="act" value="dismiss" className="btn btn-ghost btn-full">
              {t('dismiss')}
            </button>
          </>
        )}
      </div>
    </ActionForm>
  );
}

export function ReadChatButton({ threadId, caseId }: { threadId: string; caseId?: string }) {
  const t = useTranslations('admin.case');
  return (
    <ActionForm action={readChatAction} hidden={{ threadId, case: caseId }}>
      <button type="submit" className="btn btn-line">
        {t('readChat')}
      </button>
    </ActionForm>
  );
}
