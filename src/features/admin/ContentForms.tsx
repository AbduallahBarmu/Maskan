'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  decideEventAction,
  messageModerationAction,
  postAction,
  readChatAction,
  reviewPlanAction,
} from '@/server/actions/admin';
import type { PostKind } from '@/types/admin';
import { ActionForm } from './ActionForm';

/** The notice before a chat opens: the read is logged with your name. */
export function OpenChat({ threadId, caseId }: { threadId: string; caseId?: string }) {
  const t = useTranslations('admin.chat');
  return (
    <ActionForm action={readChatAction} hidden={{ threadId, case: caseId }} label={t('open')}>
      <p>{t('gate')}</p>
      <div className="row">
        <button type="submit" className="btn btn-teal">
          {t('open')}
        </button>
        <Link className="btn btn-ghost" href="/admin/flagged">
          {t('back')}
        </Link>
      </div>
    </ActionForm>
  );
}

export function MessageActions({
  threadId,
  messageId,
  canNever,
}: {
  threadId: string;
  messageId: string;
  canNever: boolean;
}) {
  const t = useTranslations('admin.chat');
  return (
    <ActionForm action={messageModerationAction} hidden={{ threadId, messageId }} label={t('act')}>
      <div className="col-s" style={{ gap: 10 }}>
        <button type="submit" name="act" value="remove" className="btn btn-danger btn-full">
          {t('remove')}
        </button>
        <button type="submit" name="act" value="warn" className="btn btn-line btn-full">
          {t('warn')}
        </button>
        <button type="submit" name="act" value="hold" className="btn btn-line btn-full">
          {t('hold')}
        </button>
        <button type="submit" name="act" value="clear" className="btn btn-ghost btn-full">
          {t('clear')}
        </button>
        {canNever && (
          <button type="submit" name="act" value="never" className="btn btn-ghost btn-full">
            {t('never')}
          </button>
        )}
      </div>
    </ActionForm>
  );
}

/**
 * Approve or refuse a new trip or event. `seen` is the text on the page: if the owner
 * changed it since, the decision is refused and the moderator reads it again.
 */
export function PostDecide({ kind, id, seen }: { kind: PostKind; id: string; seen: string }) {
  const t = useTranslations('admin.posts.decide');
  return (
    <ActionForm
      action={kind === 'event' ? decideEventAction : reviewPlanAction}
      hidden={{ id, seen }}
      label={t('title')}
    >
      <button type="submit" name="kind" value="approve" className="btn btn-teal btn-full">
        {t('approve')}
      </button>
      <details>
        <summary className="link">{t('reject')}</summary>
        <div className="fld">
          <label htmlFor="post-reason">{t('reason')}</label>
          <textarea id="post-reason" name="reason" maxLength={500} />
        </div>
        <button type="submit" name="kind" value="reject" className="btn btn-danger">
          {t(`rejectSubmit.${kind}`)}
        </button>
      </details>
    </ActionForm>
  );
}

/** For a live trip or event: take it down, or answer the reports about it. */
export function PostLive({
  kind,
  id,
  reported,
  canHide,
}: {
  kind: PostKind;
  id: string;
  reported: boolean;
  /** A trip that is not already only for women with its link. */
  canHide: boolean;
}) {
  const t = useTranslations('admin.posts.decide');
  return (
    <>
      {(reported || canHide) && (
        <ActionForm action={postAction} hidden={{ kind, id }} label={t('title')}>
          {reported && (
            <button type="submit" name="decision" value="keep" className="btn btn-line btn-full">
              {t('keep')}
            </button>
          )}
          {canHide && (
            <button type="submit" name="decision" value="private" className="btn btn-line btn-full">
              {t('private')}
            </button>
          )}
        </ActionForm>
      )}
      <ActionForm
        action={postAction}
        hidden={{ kind, id, decision: 'takeDown' }}
        label={t('takeDown')}
      >
        <div className="fld">
          <label htmlFor="take-down-reason">{t('takeDownReason')}</label>
          <textarea id="take-down-reason" name="reason" maxLength={500} />
        </div>
        <button type="submit" className="btn btn-danger btn-full">
          {t('takeDown')}
        </button>
      </ActionForm>
    </>
  );
}

export function PostRestore({ kind, id }: { kind: PostKind; id: string }) {
  const t = useTranslations('admin.posts.decide');
  return (
    <ActionForm action={postAction} hidden={{ kind, id, decision: 'restore' }} label={t('restore')}>
      <div className="fld">
        <label htmlFor="restore-reason">{t('restoreReason')}</label>
        <textarea id="restore-reason" name="reason" maxLength={500} />
      </div>
      <button type="submit" className="btn btn-teal btn-full">
        {t('restore')}
      </button>
    </ActionForm>
  );
}
