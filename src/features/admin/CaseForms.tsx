'use client';

import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/Checkbox';
import { decideCaseAction, ownerAction, readChatAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** The case page's Decide panel. Hold and Ban open their own pages to confirm. */
export function DecidePanel({
  id,
  status,
  incident,
  canRemoveMessage,
  hasAccount,
  canHold,
  canWarn,
  canBan,
  closed,
}: {
  id: string;
  status: string;
  incident: boolean;
  canRemoveMessage: boolean;
  hasAccount: boolean;
  canHold: boolean;
  canWarn: boolean;
  /** Without it she asks an admin for a ban, on the same page. */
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
          <label className="chk">
            <Checkbox name="incident" defaultChecked={incident} disabled={incident} />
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
            {canHold && (
              <button type="submit" name="act" value="hold" className="btn btn-teal btn-full">
                {t('hold')}
              </button>
            )}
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
        {hasAccount && canWarn && (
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

interface Colleague {
  id: string;
  name: string;
  onDuty: boolean;
}

/** Who has the case, and what may be done about it: take it, hand it over, give it back. */
export function OwnerPanel({
  id,
  owner,
  meId,
  admin,
  canReassign,
  closed,
  colleagues,
}: {
  id: string;
  owner?: Colleague;
  meId: string;
  /** Admins may act on a colleague's case. */
  admin: boolean;
  canReassign: boolean;
  closed: boolean;
  colleagues: Colleague[];
}) {
  const t = useTranslations('admin.case.owner');
  if (closed && !owner) return null;
  const mine = owner?.id === meId;
  const name = owner?.name ?? '';
  const line = closed
    ? t('closed', { name })
    : !owner
      ? t('nobody')
      : mine
        ? t('you')
        : !owner.onDuty
          ? t('offDuty', { name })
          : t(admin ? 'otherAdmin' : 'other', { name });
  return (
    <section className="card" aria-labelledby="owner-title">
      <h2 className="t2" id="owner-title">
        {t('title')}
      </h2>
      <p>{line}</p>
      {!closed && canReassign && (
        <ActionForm action={ownerAction} hidden={{ id }} label={t('title')}>
          {!mine && (
            <button type="submit" name="act" value="take" className="btn btn-teal btn-full">
              {t(owner ? 'takeOver' : 'take')}
            </button>
          )}
          {mine && (
            <button type="submit" name="act" value="release" className="btn btn-line btn-full">
              {t('release')}
            </button>
          )}
          {(mine || admin) && colleagues.length > 0 && (
            <details>
              <summary className="link">{t('handOver')}</summary>
              <div className="fld">
                <label htmlFor="case-to">{t('choose')}</label>
                <select id="case-to" name="to" defaultValue="">
                  <option value="">{t('none')}</option>
                  {colleagues.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.onDuty ? t('onDuty', { name: c.name }) : c.name}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" name="act" value="handOver" className="btn btn-line">
                {t('handOverSubmit')}
              </button>
            </details>
          )}
        </ActionForm>
      )}
    </section>
  );
}
