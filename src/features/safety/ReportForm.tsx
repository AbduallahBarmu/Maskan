'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { ChoiceChips } from '@/components/ChoiceChips';
import { TextField } from '@/components/TextField';
import { REPORT_DETAILS_MAX_LENGTH, REPORT_MAX_PICTURES } from '@/lib/message-rules';
import { routes } from '@/lib/routes';
import { fileReportAction, startScreenshotAction } from '@/server/actions/reports';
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
  // Each screenshot is sent to private storage as she adds it; the report keeps it once sent.
  const [pictures, setPictures] = useState<
    Array<{ id: string; url: string; state: 'sending' | 'sent' }>
  >([]);
  const [pictureFailed, setPictureFailed] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; urgent: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const tooLong = details.length > REPORT_DETAILS_MAX_LENGTH;

  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);

  /** Sends one screenshot to storage; it shows at once and is ready when "sent". */
  async function addPicture(file: File) {
    const url = URL.createObjectURL(file);
    setPictures((list) => [...list, { id: '', url, state: 'sending' }]);
    const drop = () => {
      setPictures((list) => list.filter((p) => p.url !== url));
      URL.revokeObjectURL(url);
      setPictureFailed(true);
    };
    try {
      const start = await startScreenshotAction({ type: file.type, size: file.size });
      if (!start.ok) return drop();
      const res = await fetch(start.target.url, {
        method: 'PUT',
        headers: start.target.headers,
        body: file,
      });
      if (!res.ok) return drop();
      setPictures((list) =>
        list.map((p) => (p.url === url ? { ...p, id: start.id, state: 'sent' } : p)),
      );
    } catch {
      drop();
    }
  }

  const stillSending = pictures.some((p) => p.state === 'sending');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category) return setMissing(true);
    if (stillSending) return;
    if (tooLong) return;
    setBusy(true);
    setFailed(null);
    try {
      const result = await fileReportAction(
        target,
        category,
        details,
        pictures.map((p) => p.id),
      );
      if (result.ok) setDone({ reference: result.reference, urgent: result.urgent });
      else
        setFailed(
          result.reason === 'self'
            ? t('self')
            : result.reason === 'notImage'
              ? t('notImage')
              : t('failed'),
        );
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
    <form className="fm" onSubmit={(e) => void send(e)} noValidate>
      <FormSheet>
        <div className="fm-col">
          <ChoiceChips
            label={t('whatWrong')}
            options={categories.map((c) => ({ value: c, label: tc(c) }))}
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
            error={tooLong ? t('detailsTooLong') : undefined}
          />
          <div className="col-s">
            <span className="lbl">{t('pictures')}</span>
            {pictures.length > 0 && (
              <ul className="row" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {pictures.map((p, i) => (
                  <li key={p.url} className="col-s" style={{ gap: 4, alignItems: 'center' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of her file */}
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
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []).filter((f) =>
                  f.type.startsWith('image/'),
                );
                event.target.value = '';
                const room = REPORT_MAX_PICTURES - pictures.length;
                setPictureFailed(false);
                files.slice(0, room).forEach((f) => void addPicture(f));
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
            {pictureFailed && (
              <div className="err" role="alert">
                {t('pictureFailed')}
              </div>
            )}
          </div>
        </div>
        <FormFoot
          note={t('anonymous')}
          extra={
            failed && (
              <div className="err" role="alert">
                {failed}
              </div>
            )
          }
        >
          <Link className="btn btn-line" href={backHref}>
            {t('goBack')}
          </Link>
          <FlyButton
            label={
              busy
                ? t('sending')
                : stillSending
                  ? t('uploading')
                  : failed
                    ? t('sendAgain')
                    : t('send')
            }
            long
            disabled={busy || stillSending}
          />
        </FormFoot>
      </FormSheet>
    </form>
  );
}
