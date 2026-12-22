'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { NewsBannerView, NewsEntry } from '@/features/news/NewsViews';
import { NEWS_BODY_MAX, NEWS_TITLE_MAX } from '@/lib/announcement-rules';
import { announceAction, withdrawNewsAction } from '@/server/actions/admin';
import { AUDIENCES, type Audience } from '@/types/announcement';
import { ActionForm } from './ActionForm';

/** Writes news, with a preview beside it of what members will see. */
export function AnnouncementForm({
  sizes,
  today,
}: {
  /** How many women each choice reaches now. */
  sizes: Record<Audience, number>;
  /** Istanbul day. */
  today: string;
}) {
  const t = useTranslations('admin.news');
  const tn = useTranslations('account.news');
  const [v, setV] = useState({
    title: '',
    body: '',
    audience: 'everyone' as Audience,
    important: false,
    later: false,
    day: '',
    time: '',
    lastDay: '',
  });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const title = v.title.trim() || t('preview.title');
  const body = v.body.trim() || t('preview.body');
  return (
    <div className="case">
      <section className="card" aria-label={t('write')}>
        <ActionForm
          action={announceAction}
          label={t('write')}
          // Sent from what she sees here, so a refused form never sends anything else.
          hidden={{
            audience: v.audience,
            important: v.important ? 'on' : undefined,
            day: v.later ? v.day : undefined,
            time: v.later ? v.time : undefined,
            later: v.later ? 'on' : undefined,
          }}
        >
          <div className="fld">
            <label htmlFor="news-title">{t('title')}</label>
            <input
              id="news-title"
              name="title"
              maxLength={NEWS_TITLE_MAX}
              value={v.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </div>
          <div className="fld">
            <label htmlFor="news-body">{t('body')}</label>
            <textarea
              id="news-body"
              name="body"
              rows={6}
              maxLength={NEWS_BODY_MAX}
              value={v.body}
              onChange={(e) => set({ body: e.target.value })}
            />
            <p className="hint">{t('bodyHint', { left: NEWS_BODY_MAX - v.body.length })}</p>
          </div>
          <fieldset className="fld" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ padding: 0, marginBottom: 8 }}>{t('audience')}</legend>
            <div className="row" style={{ gap: 8 }}>
              {AUDIENCES.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={v.audience === a ? 'chip on' : 'chip'}
                  aria-pressed={v.audience === a}
                  onClick={() => set({ audience: a })}
                >
                  {t('audienceSize', { who: t(`audiences.${a}`), count: sizes[a] })}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="swt">
              <span>
                {t('important')}
                <small className="muted">{t('importantHint')}</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={v.important}
                onChange={(e) => set({ important: e.target.checked })}
              />
            </label>
            <label className="swt">
              <span>
                {t('later')}
                <small className="muted">{t('laterHint')}</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={v.later}
                onChange={(e) => set({ later: e.target.checked })}
              />
            </label>
          </div>
          {v.later && (
            <div className="g2">
              <div className="fld">
                <label htmlFor="news-day">{t('day')}</label>
                <input
                  id="news-day"
                  type="date"
                  min={today}
                  value={v.day}
                  onChange={(e) => set({ day: e.target.value })}
                />
              </div>
              <div className="fld">
                <label htmlFor="news-time">{t('time')}</label>
                <input
                  id="news-time"
                  type="time"
                  value={v.time}
                  onChange={(e) => set({ time: e.target.value })}
                />
              </div>
            </div>
          )}
          <div className="fld">
            <label htmlFor="news-last">{t('lastDay')}</label>
            <input
              id="news-last"
              name="lastDay"
              type="date"
              min={v.later && v.day ? v.day : today}
              value={v.lastDay}
              onChange={(e) => set({ lastDay: e.target.value })}
            />
            <p className="hint">{t('lastDayHint')}</p>
          </div>
          <button type="submit" className="btn btn-teal btn-full">
            {t(v.later ? 'schedule' : 'publish', { count: sizes[v.audience] })}
          </button>
        </ActionForm>
      </section>
      <aside>
        <section className="card" aria-labelledby="preview-title">
          <h2 className="t2" id="preview-title">
            {t('preview.heading')}
          </h2>
          <p className="hint">{t('preview.news')}</p>
          <NewsEntry title={title} body={body} when={t('preview.when')} unread />
        </section>
        {v.important && (
          <>
            <p className="hint">{t('preview.home')}</p>
            <NewsBannerView label={tn('banner')} title={title} body={body}>
              <span className="btn btn-line btn-sm" aria-hidden="true">
                {tn('read')}
              </span>
              <span className="btn btn-ghost btn-sm" aria-hidden="true">
                {tn('close')}
              </span>
            </NewsBannerView>
          </>
        )}
      </aside>
    </div>
  );
}

/** Asks first: it leaves every member's news at once and cannot come back. */
export function WithdrawForm({ id }: { id: string }) {
  const t = useTranslations('admin.news');
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="btn btn-line btn-full" onClick={() => setAsking(true)}>
        {t('withdraw')}
      </button>
    );
  }
  return (
    <ActionForm action={withdrawNewsAction} hidden={{ id }} label={t('withdraw')}>
      <p>{t('withdrawBody')}</p>
      <button type="submit" className="btn btn-danger btn-full">
        {t('withdrawSubmit')}
      </button>
      <button type="button" className="btn btn-ghost btn-full" onClick={() => setAsking(false)}>
        {t('withdrawKeep')}
      </button>
    </ActionForm>
  );
}
