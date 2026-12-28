'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Note } from '@/components/Note';
import { Steps } from '@/components/Steps';
import { PhotoStep } from './PhotoStep';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { ChoiceChips } from '@/components/ChoiceChips';
import { TextField } from '@/components/TextField';
import {
  ADDRESS_STEP,
  LISTING_STEPS,
  MAX_WALK_MINUTES,
  MIN_PHOTOS,
  NEIGHBOURHOOD_MAX_LENGTH,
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
  /** Ids of the listing's stored photos; other names in the draft are sample photos. */
  storedPhotos: string[];
  step: number;
  /** A live or paused listing: what she sends are changes, and guests see the old one meanwhile. */
  published?: boolean;
}

/** Create or edit a listing in seven steps. Saved on every step, valid or not. */
export function ListingEditor({
  id,
  initial,
  storedPhotos,
  step: initialStep,
  published = false,
}: ListingEditorProps) {
  const t = useTranslations('hosting.editor');
  const tc = useTranslations('common');
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(initialStep);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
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

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void (step < LISTING_STEPS ? next() : submit());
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
        <div className="fm-col">
          <ChoiceChips
            label={t('step1.roomType')}
            value={draft.roomType}
            onChange={(roomType) => update({ roomType })}
            options={(['private', 'shared', 'entire', 'suite'] as const).map((value) => ({
              value,
              label: t(`step1.roomTypes.${value}`),
            }))}
            error={errors.roomType && t('errors.required')}
          />
          <ChoiceChips
            label={t('step1.bathroom')}
            value={draft.bathroom}
            onChange={(bathroom) => update({ bathroom })}
            options={(['private', 'shared'] as const).map((value) => ({
              value,
              label: t(`step1.bathrooms.${value}`),
            }))}
            error={errors.bathroom && t('errors.required')}
          />
          <ChoiceChips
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
        </div>
      );
      break;

    case 2:
      content = (
        <PhotoStep
          listingId={id}
          photos={draft.photos}
          stored={storedPhotos}
          min={MIN_PHOTOS}
          invalid={!!errors.photos}
          onChange={(photos) => update({ photos })}
        />
      );
      break;

    case 3:
      content = (
        <div className="fm-col">
          <ChoiceChips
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
          <ChoiceChips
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
        </div>
      );
      break;

    case 4:
      content = (
        <div className="fm-col">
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
          <ChoiceChips
            label={t('step4.booking')}
            value={draft.booking}
            onChange={(booking) => update({ booking })}
            options={(['request', 'instant'] as const).map((value) => ({
              value,
              label: t(`step4.bookings.${value}`),
            }))}
          />
          <ChoiceChips
            label={t('step4.whoMayAsk')}
            value={draft.whoMayAsk}
            onChange={(whoMayAsk) => update({ whoMayAsk })}
            options={(['verified', 'trusted'] as const).map((value) => ({
              value,
              label: t(`step4.whoOptions.${value}`),
            }))}
          />
        </div>
      );
      break;

    case 5:
      content = (
        <div className="fm-col">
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
          <ChoiceChips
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
          <ChoiceChips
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
        </div>
      );
      break;

    case ADDRESS_STEP:
      content = (
        <div className="fm-col">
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
        </div>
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
        <div className="fm-col">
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
        </div>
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
        <form className="fm" onSubmit={send} noValidate>
          <FormSheet>
            {content}
            <FormFoot
              extra={
                failed && (
                  <div className="err" role="alert">
                    {tc('saveFailed')}
                  </div>
                )
              }
            >
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void leave()}
              >
                {t('saveLeave')}
              </button>
              {step > 1 && (
                <button type="button" className="btn btn-line" onClick={() => goTo(step - 1)}>
                  {t('back')}
                </button>
              )}
              {step < LISTING_STEPS ? (
                <button type="submit" className="btn btn-teal" disabled={busy}>
                  {t('continue')}
                </button>
              ) : (
                <FlyButton
                  label={t(published ? 'review.submitChanges' : 'review.submit')}
                  long
                  disabled={busy}
                />
              )}
            </FormFoot>
          </FormSheet>
        </form>
      </div>
    </div>
  );
}
