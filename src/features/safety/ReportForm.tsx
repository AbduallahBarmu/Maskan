'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { TextField } from '@/components/TextField';
import { REPORT_DETAILS_MAX_LENGTH, REPORT_MAX_PICTURES } from '@/lib/message-rules';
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
  // Screenshots stay on her phone for now: only their names travel (stored in Phase 4).
  const [pictures, setPictures] = useState<Array<{ name: string; url: string }>>([]);
  const fileInput = useRef<HTMLInputElement>(null);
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
      const result = await fileReportAction(
        target,
        category,
        details,
        pictures.map((p) => p.name),
      );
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
      <div className="col-s">
        <span className="lbl">{t('pictures')}</span>
        {pictures.length > 0 && (
          <ul className="row" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {pictures.map((p, i) => (
              <li key={p.url} className="col-s" style={{ gap: 4, alignItems: 'center' }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, never uploaded */}
                <img
                  src={p.url}
                  alt={t('pictureAlt', { n: i + 1 })}
                  width={72}
                  height={72}
                  style={{ objectFit: 'cover', borderRadius: 8 }}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={t('removePicture', { n: i + 1 })}
                  onClick={() => setPictures(pictures.filter((x) => x.url !== p.url))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []).filter((f) =>
              f.type.startsWith('image/'),
            );
            event.target.value = '';
            const room = REPORT_MAX_PICTURES - pictures.length;
            setPictures([
              ...pictures,
              ...files.slice(0, room).map((f) => ({ name: f.name, url: URL.createObjectURL(f) })),
            ]);
          }}
        />
        {pictures.length < REPORT_MAX_PICTURES && (
          <div>
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => fileInput.current?.click()}
            >
              {t('addPictures')}
            </button>
          </div>
        )}
        <span className="hint">{t('picturesHint', { max: REPORT_MAX_PICTURES })}</span>
      </div>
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
