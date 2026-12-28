'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { PushButton } from '@/components/PushButton';
import { routes } from '@/lib/routes';
import { blockAction, cancelAndBlockAction } from '@/server/actions/messages';

export function BlockForm({
  threadId,
  name,
  activeStay,
}: {
  threadId: string;
  name: string;
  /** A confirmed stay together: it is cancelled first. */
  activeStay: boolean;
}) {
  const t = useTranslations('messages');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);

  async function block() {
    setBusy(true);
    setFailed(false);
    try {
      const result = activeStay
        ? await cancelAndBlockAction(threadId, t('cancelNote'))
        : await blockAction(threadId);
      if (result.ok) setDone(true);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="narrow col">
        <h1 className="d2">{t('blockedTitle')}</h1>
        <div role="status">
          <div className="toast">
            <i>
              <Icon name="check" size={14} />
            </i>
            <span>{t('blockedToast', { name })}</span>
          </div>
        </div>
        <div>
          <Link className="btn btn-teal" href={routes.messages}>
            {t('backToMessages')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="narrow col">
      <h1 className="d2">{t('blockTitle', { name })}</h1>
      <section className="card">
        <p>{t('blockBody')}</p>
        {activeStay && <p className="hint">{t('activeStay')}</p>}
        {failed && (
          <div className="err" role="alert">
            {t('failed')}
          </div>
        )}
        <div className="row">
          <PushButton
            small
            color="red"
            label={activeStay ? t('cancelAndBlock') : t('blockNow')}
            disabled={busy}
            onClick={() => void block()}
          />
          <Link className="btn btn-line" href={routes.threadReport(threadId)}>
            {t('reportInstead')}
          </Link>
          <Link className="btn btn-ghost" href={routes.thread(threadId)}>
            {t('goBack')}
          </Link>
        </div>
      </section>
    </div>
  );
}
