'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { TextField } from '@/components/TextField';
import { REPORT_DETAILS_MAX_LENGTH } from '@/lib/message-rules';
import { routes } from '@/lib/routes';
import { fileReportAction } from '@/server/actions/reports';
import type { ReportCategory, ReportTarget } from '@/types/report';

const categories: ReportCategory[] = [
  'safety',
  'suspectedMan',
  'harassment',
  'fraud',
  'rules',
  'spam',
  'other',
];

/** What is wrong, what happened, send. Then the reference and, if urgent, the 4-hour promise. */
export function ReportForm({ target, backHref }: { target: ReportTarget; backHref: string }) {
  const t = useTranslations('report');
  const tc = useTranslations('messages.categories');
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [missing, setMissing] = useState(false);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; urgent: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const tooLong = details.length > REPORT_DETAILS_MAX_LENGTH;

  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);

  async function send() {
    if (!category) return setMissing(true);
    if (tooLong) return;
    setBusy(true);
    setFailed(null);
    try {
      const result = await fileReportAction(target, category, details);
      if (result.ok) setDone({ reference: result.reference, urgent: result.urgent });
      else setFailed(result.reason === 'self' ? t('self') : t('failed'));
    } catch {
      setFailed(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const held = done.urgent && target.kind !== 'general';
    return (
      <section className="card">
        <h2 className="t2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {t('sentTitle')}
        </h2>
        <p>{t('reference', { reference: done.reference })}</p>
        <p className={done.urgent ? 'strong' : undefined}>
          {done.urgent ? t('urgent') : t('notUrgent')}
        </p>
        {held && <p>{t('held')}</p>}
        <div className="row">
          <Link className="btn btn-teal" href={routes.myReports}>
            {t('follow')}
          </Link>
          <Link className="btn btn-line" href={backHref}>
            {t('goBack')}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <div className="col-s" role="radiogroup" aria-label={t('whatWrong')}>
        <span className="lbl">{t('whatWrong')}</span>
        <div className="row">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={category === c}
              className={category === c ? 'chip on' : 'chip'}
              onClick={() => {
                setCategory(c);
                setMissing(false);
              }}
            >
              {tc(c)}
            </button>
          ))}
        </div>
        {missing && (
          <div className="err" role="alert">
            {t('categoryRequired')}
          </div>
        )}
      </div>
      <TextField
        multiline
        id="report-details"
        label={t('details')}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        error={tooLong ? t('detailsTooLong') : undefined}
      />
      <p className="hint">{t('anonymous')}</p>
      {failed && (
        <div className="err" role="alert">
          {failed}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void send()}>
          {busy ? t('sending') : failed ? t('sendAgain') : t('send')}
        </button>
        <Link className="btn btn-line" href={backHref}>
          {t('goBack')}
        </Link>
      </div>
    </section>
  );
}
