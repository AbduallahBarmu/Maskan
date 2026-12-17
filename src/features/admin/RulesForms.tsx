'use client';

import { useTranslations } from 'next-intl';
import { ruleWordAction, thresholdsAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** One word or phrase, with × to remove it (supervisors). */
export function WordChip({
  word,
  list,
  canEdit,
}: {
  word: string;
  list: 'trigger' | 'never';
  canEdit: boolean;
}) {
  const t = useTranslations('admin.rules');
  if (!canEdit) return <li className="word">{word}</li>;
  return (
    <li className="word">
      {word}
      <ActionForm action={ruleWordAction} hidden={{ list, op: 'remove', word }} className="inline">
        <button type="submit" aria-label={t('removeWord', { word })}>
          ×
        </button>
      </ActionForm>
    </li>
  );
}

export function AddWord({ list }: { list: 'trigger' | 'never' }) {
  const t = useTranslations('admin.rules');
  const id = `add-${list}`;
  return (
    <ActionForm
      action={ruleWordAction}
      hidden={{ list, op: 'add' }}
      label={t(list === 'never' ? 'addNever' : 'addWord')}
    >
      <div className="row" style={{ alignItems: 'end' }}>
        <div className="fld" style={{ flex: 1 }}>
          <label htmlFor={id}>{t(list === 'never' ? 'addNever' : 'addWord')}</label>
          <input id={id} name="word" maxLength={40} />
        </div>
        <button type="submit" className="btn btn-line">
          {t('add')}
        </button>
      </div>
    </ActionForm>
  );
}

export function Thresholds({
  review,
  pause,
  canEdit,
}: {
  review: number;
  pause: number | null;
  canEdit: boolean;
}) {
  const t = useTranslations('admin.rules');
  return (
    <ActionForm action={thresholdsAction} label={t('safety')}>
      <div className="fld">
        <label htmlFor="review-above">{t('reviewAbove')}</label>
        <select
          id="review-above"
          name="reviewAbove"
          defaultValue={String(review)}
          disabled={!canEdit}
        >
          <option value="0.7">{t('review07')}</option>
          <option value="0.6">{t('review06')}</option>
          <option value="0.8">{t('review08')}</option>
        </select>
      </div>
      <div className="fld">
        <label htmlFor="pause-above">{t('pauseAbove')}</label>
        <select
          id="pause-above"
          name="pauseAbove"
          defaultValue={pause === null ? 'never' : String(pause)}
          disabled={!canEdit}
        >
          <option value="0.9">0.90</option>
          <option value="0.95">0.95</option>
          <option value="never">{t('never')}</option>
        </select>
      </div>
      <p className="hint">{t('lower')}</p>
      {canEdit && (
        <button type="submit" className="btn btn-line">
          {t('save')}
        </button>
      )}
    </ActionForm>
  );
}

export function RemoveNever({ phrase }: { phrase: string }) {
  const t = useTranslations('admin.rules');
  return (
    <ActionForm action={ruleWordAction} hidden={{ list: 'never', op: 'remove', word: phrase }}>
      <button
        type="submit"
        className="btn btn-ghost btn-sm"
        aria-label={t('removeWord', { word: phrase })}
      >
        {t('remove')}
      </button>
    </ActionForm>
  );
}
