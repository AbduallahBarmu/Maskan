'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Note } from '@/components/Note';
import { Steps } from '@/components/Steps';
import { TextField } from '@/components/TextField';
import {
  ADDRESS_STEP,
  LISTING_STEPS,
  MAX_WALK_MINUTES,
  MIN_PHOTOS,
  NEIGHBOURHOOD_MAX_LENGTH,
  photosMissing,
  STREET_MAX_LENGTH,
  validateStep,
  type DraftErrors,
} from '@/lib/hosting-rules';
import { countryOf, isStayCity, STAY_CITIES } from '@/lib/places';
import { routes } from '@/lib/routes';
import { saveDraftAction, submitListingAction } from '@/server/actions/hosting';
import { AMENITIES, type ListingAddress, type ListingDraft } from '@/types/hosting';

export interface ListingEditorProps {
  id: string;
  initial: ListingDraft;
  step: number;
}

/** Chips that work as a single choice. */
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string;
}) {
  return (
    <div className="col-s" role="radiogroup" aria-label={label}>
      <span className="lbl">{label}</span>
      <div className="row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={value === option.value ? 'chip on' : 'chip'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {error && <div className="err">{error}</div>}
    </div>
  );
}

/** Create or edit a listing in seven steps. Saved on every step, valid or not. */
export function ListingEditor({ id, initial, step: initialStep }: ListingEditorProps) {
  const t = useTranslations('hosting.editor');
  const tc = useTranslations('common');
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(initialStep);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const update = (patch: Partial<ListingDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const address: ListingAddress = draft.address ?? {
    city: '' as ListingAddress['city'],
    country: '',
    neighbourhood: '',
    street: '',
  };
  const updateAddress = (patch: Partial<ListingAddress>) =>
    setDraft((d) => {
      const next = { ...address, ...d.address, ...patch };
      return {
        ...d,
        address: { ...next, country: isStayCity(next.city) ? countryOf(next.city) : '' },
      };
    });

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(
    () => () => Object.values(previews).forEach((url) => URL.revokeObjectURL(url)),
    [previews],
  );

  async function save(): Promise<boolean> {
    setBusy(true);
    setFailed(false);
    try {
      const result = await saveDraftAction(id, draft);
      if (!result.ok) setFailed(true);
      return result.ok;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function goTo(next: number) {
    setErrors({});
    setStep(next);
    router.replace(routes.hostingEdit(id, next), { scroll: false });
  }

  async function next() {
    const found = validateStep(step, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (await save()) goTo(step + 1);
  }

  async function leave() {
    if (await save()) router.push(routes.hostingListings);
  }

  async function submit() {
    const found = validateStep(LISTING_STEPS, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (!(await save())) return;
    setBusy(true);
    try {
      const result = await submitListingAction(id);
      if (result.ok) router.push(routes.hostingListing(id));
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const titles = [
    t('step1.title'),
    t('step2.title'),
    t('step3.title'),
    t('step4.title'),
    t('step5.title'),
    t('address.title'),
    t('review.title'),
  ];

  let content: ReactNode;
  switch (step) {
    case 1:
      content = (
        <section className="card">
          <Choice
            label={t('step1.roomType')}
            value={draft.roomType}
            onChange={(roomType) => update({ roomType })}
            options={(['private', 'shared', 'entire', 'suite'] as const).map((value) => ({
              value,
              label: t(`step1.roomTypes.${value}`),
            }))}
            error={errors.roomType && t('errors.required')}
          />
          <Choice
            label={t('step1.bathroom')}
            value={draft.bathroom}
            onChange={(bathroom) => update({ bathroom })}
            options={(['private', 'shared'] as const).map((value) => ({
              value,
              label: t(`step1.bathrooms.${value}`),
            }))}
            error={errors.bathroom && t('errors.required')}
          />
          <Choice
            label={t('step1.womenOnly')}
            value={draft.womenOnly}
            onChange={(womenOnly) => update({ womenOnly })}
            options={(['full', 'scheduled'] as const).map((value) => ({
              value,
              label: t(`step1.womenOnlyOptions.${value}`),
            }))}
            error={errors.womenOnly && t('errors.required')}
          />
          <p className="hint">{t('step1.womenOnlyHint')}</p>
          <TextField
            id="l-title"
            label={t('step1.titleLabel')}
            placeholder={t('step1.titlePlaceholder')}
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            error={
              errors.title === 'tooLong'
                ? t('errors.titleTooLong')
                : errors.title && t('errors.titleRequired')
            }
          />
          <TextField
            multiline
            id="l-desc"
            label={t('step1.description')}
            placeholder={t('step1.descriptionPlaceholder')}
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
            error={errors.description && t('errors.descriptionRequired')}
          />
        </section>
      );
      break;

    case 2: {
      const missing = photosMissing(draft);
      const slots = Math.max(6, draft.photos.length);
      content = (
        <section className="card">
          <p>{t('step2.body', { min: MIN_PHOTOS })}</p>
          <div
            style={{
              display: 'grid',
              gap: 10,
              gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
            }}
          >
            {Array.from({ length: slots }, (_, i) => {
              const name = draft.photos[i];
              const preview = name ? previews[name] : undefined;
              return (
                <div
                  key={i}
                  className="photo ratio"
                  style={{ position: 'relative', overflow: 'hidden' }}
                >
                  {preview ? (
                    // Her own photo before upload; next/image cannot load blob URLs.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt={t('step2.photo', { n: i + 1 })}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span
                      style={{
                        paddingTop: 28,
                        fontSize: 13,
                        overflowWrap: 'anywhere',
                        textAlign: 'center',
                      }}
                    >
                      {name ?? t('step2.photo', { n: i + 1 })}
                    </span>
                  )}
                  {name && (
                    <button
                      type="button"
                      className="btn btn-sm btn-line"
                      style={{
                        position: 'absolute',
                        insetBlockStart: 4,
                        insetInlineEnd: 4,
                        minHeight: 36,
                        width: 36,
                        padding: 0,
                      }}
                      aria-label={t('step2.remove', { n: i + 1 })}
                      onClick={() => update({ photos: draft.photos.filter((_, j) => j !== i) })}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {missing > 0 && (
            <p
              className={errors.photos ? 'err' : 'hint'}
              role={errors.photos ? 'alert' : undefined}
            >
              {t('step2.missing', { count: draft.photos.length, min: MIN_PHOTOS, left: missing })}
            </p>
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
              const names = files.map((f, i) => `${Date.now()}-${i}-${f.name}`);
              setPreviews((p) => ({
                ...p,
                ...Object.fromEntries(files.map((f, i) => [names[i], URL.createObjectURL(f)])),
              }));
              update({ photos: [...draft.photos, ...names] });
            }}
          />
          <div>
            <button
              type="button"
              className="btn btn-line"
              onClick={() => fileInput.current?.click()}
            >
              {t('step2.add')}
            </button>
          </div>
        </section>
      );
      break;
    }

    case 3:
      content = (
        <section className="card">
          <Choice
            label={t('step3.type')}
            value={draft.free === undefined ? undefined : draft.free ? 'free' : 'paid'}
            onChange={(value) => update({ free: value === 'free' })}
            options={(['free', 'paid'] as const).map((value) => ({
              value,
              label: t(`step3.${value}`),
            }))}
            error={errors.price && t('errors.priceRequired')}
          />
          {draft.free === false && (
            <div className="fg3">
              <TextField
                id="l-amount"
                type="number"
                inputMode="numeric"
                min={1}
                label={t('step3.amount')}
                value={draft.amount ?? ''}
                onChange={(e) =>
                  update({ amount: e.target.value ? Number(e.target.value) : undefined })
                }
              />
              <div className="fld">
                <label htmlFor="l-period">{t('step3.period')}</label>
                <select
                  id="l-period"
                  value={draft.period}
                  onChange={(e) => update({ period: e.target.value as ListingDraft['period'] })}
                >
                  {(['night', 'week', 'month'] as const).map((p) => (
                    <option key={p} value={p}>
                      {t(`step3.periods.${p}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label htmlFor="l-currency">{t('step3.currency')}</label>
                <select
                  id="l-currency"
                  value={draft.currency}
                  onChange={(e) => update({ currency: e.target.value as ListingDraft['currency'] })}
                >
                  {(['TRY', 'USD', 'EUR'] as const).map((c) => (
                    <option key={c} value={c}>
                      {t(`step3.currencies.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <Choice
            label={t('step3.why')}
            value={draft.why}
            onChange={(why) => update({ why })}
            options={(['reward', 'income', 'both'] as const).map((value) => ({
              value,
              label: t(`step3.whys.${value}`),
            }))}
            error={errors.why && t('errors.required')}
          />
          <Note icon="coin">{t('step3.note')}</Note>
        </section>
      );
      break;

    case 4:
      content = (
        <section className="card">
          <p className="hint">{t('step4.calendarNote')}</p>
          <div className="g2" style={{ gap: 16 }}>
            <TextField
              id="l-min"
              type="number"
              min={1}
              label={t('step4.minNights')}
              value={draft.minNights}
              onChange={(e) => update({ minNights: Number(e.target.value) })}
              error={errors.nights && t('errors.nights')}
            />
            <TextField
              id="l-max"
              type="number"
              min={1}
              label={t('step4.maxNights')}
              value={draft.maxNights}
              onChange={(e) => update({ maxNights: Number(e.target.value) })}
            />
          </div>
          <Choice
            label={t('step4.booking')}
            value={draft.booking}
            onChange={(booking) => update({ booking })}
            options={(['request', 'instant'] as const).map((value) => ({
              value,
              label: t(`step4.bookings.${value}`),
            }))}
          />
          <Choice
            label={t('step4.whoMayAsk')}
            value={draft.whoMayAsk}
            onChange={(whoMayAsk) => update({ whoMayAsk })}
            options={(['verified', 'trusted'] as const).map((value) => ({
              value,
              label: t(`step4.whoOptions.${value}`),
            }))}
          />
        </section>
      );
      break;

    case 5:
      content = (
        <section className="card">
          <div className="col-s" role="group" aria-labelledby="l-amen">
            <span className="lbl" id="l-amen">
              {t('step5.amenities')}
            </span>
            <div className="row">
              {AMENITIES.map((a) => {
                const on = draft.amenities.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    className={on ? 'chip on' : 'chip'}
                    aria-pressed={on}
                    onClick={() =>
                      update({
                        amenities: on
                          ? draft.amenities.filter((x) => x !== a)
                          : [...draft.amenities, a],
                      })
                    }
                  >
                    {t(`step5.amenityOptions.${a}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="g2" style={{ gap: 16 }}>
            <TextField
              id="l-quiet"
              label={t('step5.quietHours')}
              placeholder="23:00 to 7:00"
              value={draft.quietHours}
              onChange={(e) => update({ quietHours: e.target.value })}
            />
            <TextField
              id="l-guest-hours"
              label={t('step5.guestHours')}
              value={draft.guestHours}
              onChange={(e) => update({ guestHours: e.target.value })}
            />
          </div>
          <TextField
            id="l-who"
            label={t('step5.whoLivesHere')}
            value={draft.whoLivesHere}
            onChange={(e) => update({ whoLivesHere: e.target.value })}
          />
          <Choice
            label={t('step5.pets')}
            value={draft.pets}
            onChange={(pets) => update({ pets })}
            options={(['none', 'cat', 'dog'] as const).map((value) => ({
              value,
              label: t(`step5.petOptions.${value}`),
            }))}
          />
          <div className="g2" style={{ gap: 16 }}>
            <TextField
              id="l-masjid"
              type="number"
              min={0}
              step={1}
              max={MAX_WALK_MINUTES}
              label={t('step5.masjid')}
              error={errors.masjidMinutes && t('errors.walkMinutes')}
              value={draft.masjidMinutes ?? ''}
              onChange={(e) =>
                update({ masjidMinutes: e.target.value ? Number(e.target.value) : undefined })
              }
            />
            <TextField
              id="l-transport"
              type="number"
              min={0}
              step={1}
              max={MAX_WALK_MINUTES}
              label={t('step5.transport')}
              error={errors.transportMinutes && t('errors.walkMinutes')}
              value={draft.transportMinutes ?? ''}
              onChange={(e) =>
                update({ transportMinutes: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </div>
          <Choice
            label={t('step5.cancellation')}
            value={draft.cancellation}
            onChange={(cancellation) => update({ cancellation })}
            options={(['flexible', 'moderate', 'strict'] as const).map((value) => ({
              value,
              label: t(`step5.policies.${value}`),
            }))}
            error={errors.cancellation && t('errors.required')}
          />
          <p className="hint">{t('step5.cancellationHint')}</p>
        </section>
      );
      break;

    case ADDRESS_STEP:
      content = (
        <section className="card col">
          <div className="g2" style={{ gap: 16 }}>
            <div className={errors.city ? 'fld bad' : 'fld'}>
              <label htmlFor="l-city">{t('address.city')}</label>
              <select
                id="l-city"
                value={address.city}
                aria-invalid={!!errors.city}
                aria-describedby={errors.city ? 'l-city-n' : undefined}
                onChange={(e) => updateAddress({ city: e.target.value as ListingAddress['city'] })}
              >
                <option value="" disabled>
                  {t('address.chooseCity')}
                </option>
                {STAY_CITIES.map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
              {errors.city && (
                <div className="err" id="l-city-n">
                  {t('errors.cityRequired')}
                </div>
              )}
            </div>
            <TextField
              id="l-country"
              label={t('address.country')}
              value={address.country}
              readOnly
              hint={t('address.countryHint')}
            />
          </div>
          <TextField
            id="l-neighbourhood"
            label={t('address.neighbourhood')}
            placeholder={t('address.neighbourhoodPlaceholder')}
            value={address.neighbourhood}
            maxLength={NEIGHBOURHOOD_MAX_LENGTH}
            autoComplete="address-level3"
            error={
              errors.neighbourhood &&
              (errors.neighbourhood === 'tooLong'
                ? t('errors.neighbourhoodTooLong')
                : t('errors.neighbourhoodRequired'))
            }
            onChange={(e) => updateAddress({ neighbourhood: e.target.value })}
          />
          <TextField
            id="l-street"
            label={t('address.street')}
            placeholder={t('address.streetPlaceholder')}
            value={address.street}
            maxLength={STREET_MAX_LENGTH}
            autoComplete="street-address"
            hint={t('address.streetHint')}
            error={
              errors.street &&
              (errors.street === 'tooLong' ? t('errors.streetTooLong') : t('errors.streetRequired'))
            }
            onChange={(e) => updateAddress({ street: e.target.value })}
          />
          <Note icon="lock" tone="teal">
            {t('review.addressNote')}
          </Note>
        </section>
      );
      break;

    default: {
      const rows: Array<{ label: string; value: string; step: number }> = [
        {
          label: t('review.room'),
          value: [
            draft.roomType && t(`step1.roomTypes.${draft.roomType}`),
            draft.bathroom &&
              `${t(`step1.bathrooms.${draft.bathroom}`).toLowerCase()} ${t('step1.bathroom').toLowerCase()}`,
            draft.womenOnly && t(`step1.womenOnlyOptions.${draft.womenOnly}`).toLowerCase(),
          ]
            .filter(Boolean)
            .join(', '),
          step: 1,
        },
        {
          label: t('review.photos'),
          value: t('review.photosValue', { count: draft.photos.length }),
          step: 2,
        },
        {
          label: t('review.price'),
          value:
            draft.free === undefined
              ? ''
              : draft.free
                ? t('step3.free')
                : `${draft.amount ?? ''} ${draft.currency}, ${t(`step3.periods.${draft.period}`).toLowerCase()}`,
          step: 3,
        },
        {
          label: t('review.stay'),
          value: t('review.stayValue', {
            min: draft.minNights,
            max: draft.maxNights,
            booking: t(`step4.bookings.${draft.booking}`).toLowerCase(),
          }),
          step: 4,
        },
        {
          label: t('review.rules'),
          value: [
            draft.quietHours && `${t('step5.quietHours')} ${draft.quietHours}`,
            ...draft.amenities.map((a) => t(`step5.amenityOptions.${a}`).toLowerCase()),
          ]
            .filter(Boolean)
            .join(', '),
          step: 5,
        },
        {
          label: t('review.address'),
          value:
            draft.address && isStayCity(draft.address.city)
              ? [draft.address.neighbourhood, draft.address.city].filter(Boolean).join(', ')
              : '',
          step: ADDRESS_STEP,
        },
      ];
      const incomplete = Object.keys(errors).length > 0;
      content = (
        <section className="card">
          {rows.map((row) => (
            <div key={row.step} className="li">
              <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 180 }}>
                <span className="strong">{row.label}</span>
                <span className="muted">{row.value || t('review.none')}</span>
              </div>
              <button
                type="button"
                className="btn btn-line btn-sm"
                aria-label={`${t('review.edit')}: ${row.label}`}
                onClick={() => goTo(row.step)}
              >
                {t('review.edit')}
              </button>
            </div>
          ))}
          {incomplete && (
            <div className="err" role="alert">
              {t('review.incomplete')}
            </div>
          )}
          <Note icon="lock" tone="teal">
            {t('review.addressNote')}
          </Note>
        </section>
      );
    }
  }

  return (
    <div className="col-l">
      <div className="narrow col">
        <Steps
          current={step}
          total={LISTING_STEPS}
          label={tc('steps', { current: step, total: LISTING_STEPS })}
        />
        <h1 className="d2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {titles[step - 1]}
        </h1>
        {content}
        {failed && (
          <div className="err" role="alert">
            {tc('saveFailed')}
          </div>
        )}
        <div className="row">
          {step < LISTING_STEPS ? (
            <button
              type="button"
              className="btn btn-teal"
              disabled={busy}
              onClick={() => void next()}
            >
              {t('continue')}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-teal"
              disabled={busy}
              onClick={() => void submit()}
            >
              {t('review.submit')}
            </button>
          )}
          {step > 1 && (
            <button type="button" className="btn btn-line" onClick={() => goTo(step - 1)}>
              {t('back')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => void leave()}
          >
            {t('saveLeave')}
          </button>
        </div>
      </div>
    </div>
  );
}
