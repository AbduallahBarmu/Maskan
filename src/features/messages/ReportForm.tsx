'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { ChoiceChips } from '@/components/ChoiceChips';
import { TextField } from '@/components/TextField';
import { REPORT_DETAILS_MAX_LENGTH } from '@/lib/message-rules';
import { routes } from '@/lib/routes';
import { reportMessageAction } from '@/server/actions/messages';
import type { ReportCategory } from '@/types/message';

const categories: ReportCategory[] = [
  'safety',
  'suspectedMan',
  'harassment',
  'fraud',
  'rules',
  'spam',
  'other',
];

export function ReportForm({
  threadId,
  messageId,
  canBlock,
}: {
  threadId: string;
  messageId: string;
  /** A stay chat: she can block the other member afterwards. */
  canBlock: boolean;
}) {
  const t = useTranslations('messages');
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [missing, setMissing] = useState(false);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<{ reference: string; urgent: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category) return setMissing(true);
    if (details.length > REPORT_DETAILS_MAX_LENGTH) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await reportMessageAction(threadId, messageId, category, details);
      if (result.ok) setDone({ reference: result.reference, urgent: result.urgent });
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
        <h1 className="d2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {t('reportedTitle')}
        </h1>
        <section className="card">
          <p>{t('reportedBody', { reference: done.reference, urgent: String(done.urgent) })}</p>
          <div className="row">
            {canBlock && (
              <Link className="btn btn-teal" href={routes.threadBlock(threadId)}>
                {t('blockToo')}
              </Link>
            )}
            <Link className="btn btn-line" href={routes.myReports}>
              {t('followReport')}
            </Link>
            <Link className="btn btn-ghost" href={routes.thread(threadId)}>
              {t('goBack')}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <form className="fm" onSubmit={(e) => void send(e)} noValidate>
      <FormSheet>
        <div className="fm-col">
          <ChoiceChips
            label={t('whatWrong')}
            options={categories.map((c) => ({ value: c, label: t(`categories.${c}`) }))}
            value={category}
            onChange={(c) => {
              setCategory(c);
              setMissing(false);
            }}
            error={missing ? t('categoryRequired') : undefined}
          />
          <TextField
            multiline
            id="report-details"
            label={t('details')}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            error={details.length > REPORT_DETAILS_MAX_LENGTH ? t('detailsTooLong') : undefined}
          />
        </div>
        <FormFoot
          note={t('anonymous')}
          extra={
            failed && (
              <div className="err" role="alert">
                {t('failed')}
              </div>
            )
          }
        >
          <Link className="btn btn-line" href={routes.thread(threadId)}>
            {t('goBack')}
          </Link>
          <FlyButton label={t('sendReport')} long disabled={busy} />
        </FormFoot>
      </FormSheet>
    </form>
  );
}
