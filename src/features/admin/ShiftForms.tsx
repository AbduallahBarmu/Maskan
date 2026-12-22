'use client';

import { useTranslations } from 'next-intl';
import { SHIFT_REPEATS } from '@/lib/shift-rules';
import { removeShiftAction, shiftAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** Plans a shift, once or repeated. */
export function ShiftForm({
  people,
  today,
}: {
  people: Array<{ id: string; name: string }>;
  /** The first day that can be chosen. */
  today: string;
}) {
  const t = useTranslations('admin.staff');
  return (
    <ActionForm action={shiftAction} label={t('add')}>
      <div className="fld">
        <label htmlFor="shift-person">{t('person')}</label>
        <select id="shift-person" name="staffId" defaultValue="">
          <option value="">{t('choose')}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="fld">
        <label htmlFor="shift-day">{t('day')}</label>
        <input id="shift-day" name="day" type="date" min={today} defaultValue={today} />
      </div>
      <div className="g2">
        <div className="fld">
          <label htmlFor="shift-from">{t('from')}</label>
          <input id="shift-from" name="from" type="time" />
        </div>
        <div className="fld">
          <label htmlFor="shift-to">{t('to')}</label>
          <input id="shift-to" name="to" type="time" />
        </div>
      </div>
      <p className="hint">{t('night')}</p>
      <div className="fld">
        <label htmlFor="shift-repeat">{t('repeat')}</label>
        <select id="shift-repeat" name="repeat" defaultValue="once">
          {SHIFT_REPEATS.map((r) => (
            <option key={r} value={r}>
              {t(`repeats.${r}`)}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn btn-teal btn-full">
        {t('submit')}
      </button>
    </ActionForm>
  );
}

export function RemoveShift({ id, shift }: { id: string; shift: string }) {
  const t = useTranslations('admin.staff');
  return (
    <ActionForm action={removeShiftAction} hidden={{ id }}>
      <button
        type="submit"
        className="btn btn-ghost btn-sm"
        aria-label={t('removeLabel', { shift })}
      >
        {t('remove')}
      </button>
    </ActionForm>
  );
}
