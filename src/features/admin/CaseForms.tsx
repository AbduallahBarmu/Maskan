'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  caseMessageAction,
  decideCaseAction,
  readChatAction,
  toSupervisorAction,
} from '@/server/actions/admin';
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
              {t('ban')}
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

export function WriteToThem({ id, hasAccount }: { id: string; hasAccount: boolean }) {
  const t = useTranslations('admin.case');
  return (
    <ActionForm action={caseMessageAction} hidden={{ id }} label={t('write')}>
      <div className="fld">
        <label htmlFor="to-reporter">{t('toReporter')}</label>
        <textarea
          id="to-reporter"
          name="toReporter"
          maxLength={1000}
          placeholder={t('toReporterHint')}
        />
      </div>
      {hasAccount && (
        <div className="fld">
          <label htmlFor="to-reported">{t('toReported')}</label>
          <textarea
            id="to-reported"
            name="toReported"
            maxLength={1000}
            placeholder={t('toReportedHint')}
          />
        </div>
      )}
      <p className="hint">{t('neither')}</p>
      <button type="submit" className="btn btn-line">
        {t('send')}
      </button>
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

export function ToSupervisor({ id }: { id: string }) {
  const t = useTranslations('admin.case');
  return (
    <ActionForm action={toSupervisorAction} hidden={{ id }}>
      <button type="submit" className="btn btn-line btn-full">
        {t('toSupervisor')}
      </button>
    </ActionForm>
  );
}

export function AlertLink({ id }: { id: string }) {
  const t = useTranslations('admin.case');
  return (
    <Link className="btn btn-line btn-full" href={`/admin/reports/${id}/alert`}>
      {t('alert')}
    </Link>
  );
}
