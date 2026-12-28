'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Checkbox } from '@/components/Checkbox';
import { Avatar } from '@/components/Avatar';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormGroup } from '@/components/FormGroup';
import { FormSheet } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { Toast, useToast } from '@/components/Toast';
import { TextField } from '@/components/TextField';
import { profileLanguages } from '@/lib/languages';
import {
  ageOn,
  ageRange,
  BIO_MAX_LENGTH,
  daysInMonth,
  MIN_AGE,
  toIsoDate,
  validateProfile,
  type ProfileErrors,
} from '@/lib/profile-rules';
import { routes } from '@/lib/routes';
import {
  saveProfileAction,
  setupProfileAction,
  startProfilePhotoAction,
} from '@/server/actions/profile';
import type { ProfileUpdate } from '@/server/services/members';
import { PhotoButton } from './PhotoButton';

export interface ProfileFormValues {
  displayName: string;
  photo?: string;
  bio: string;
  birthDate: string | null;
  city: string;
  homeCity?: string;
  languages: string[];
  prayerFoodNeeds?: string;
  wearsHijab?: boolean;
}

export interface ProfileFormProps {
  /** `setup` is sign-up step 6; `edit` is Account › Edit profile. */
  mode: 'setup' | 'edit';
  initial: ProfileFormValues;
  /** Today as an ISO date, from the server, for the age shown under the date of birth. */
  todayIso: string;
}

function splitDate(iso: string | null) {
  if (!iso) return { year: 0, month: 0, day: 0 };
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
}

export function ProfileForm({ mode, initial, todayIso }: ProfileFormProps) {
  const t = useTranslations('profileSetup');
  const te = useTranslations('account.edit');
  const tp = useTranslations('privacy.seen.items');
  const tc = useTranslations('common');
  const router = useRouter();
  const today = useMemo(() => new Date(`${todayIso}T12:00:00Z`), [todayIso]);
  const toast = useToast();

  const [displayName, setDisplayName] = useState(initial.displayName);
  const [bio, setBio] = useState(initial.bio);
  const [{ year, month, day }, setDate] = useState(splitDate(initial.birthDate));
  const [city, setCity] = useState(mode === 'edit' ? (initial.homeCity ?? '') : initial.city);
  const [languages, setLanguages] = useState(initial.languages);
  const [needs, setNeeds] = useState(initial.prayerFoodNeeds ?? '');
  const [hijab, setHijab] = useState(initial.wearsHijab ?? false);
  const [photo, setPhoto] = useState<File | null>(null);
  // Sent to storage once, on the first save after she picks it.
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  const birthDate = toIsoDate(year, month, day);
  const age = birthDate ? ageOn(birthDate, today) : null;
  const thisYear = today.getUTCFullYear();
  // Down to 16 so that "too young" can be chosen and explained, not hidden.
  const years = Array.from({ length: thisYear - 16 - 1940 + 1 }, (_, i) => thisYear - 16 - i);
  const days = Array.from(
    { length: year && month ? daysInMonth(year, month) : 31 },
    (_, i) => i + 1,
  );

  /** Sends the photo she picked to storage; its id goes with the profile. */
  async function sendPhoto(file: File): Promise<string | null> {
    const start = await startProfilePhotoAction({ type: file.type, size: file.size });
    if (!start.ok) return null;
    const res = await fetch(start.target.url, {
      method: 'PUT',
      headers: start.target.headers,
      body: file,
    });
    return res.ok ? start.id : null;
  }

  function update(): ProfileUpdate {
    return {
      displayName,
      bio,
      birthDate,
      city: mode === 'edit' ? initial.city : city,
      homeCity: mode === 'edit' ? city : initial.homeCity,
      languages,
      prayerFoodNeeds: needs,
      ...(mode === 'edit' && { wearsHijab: hijab }),
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const local = validateProfile(update(), today);
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    setBusy(true);
    setSaveFailed(false);
    try {
      let sentPhoto = photoId;
      if (photo && !sentPhoto) {
        sentPhoto = await sendPhoto(photo);
        if (!sentPhoto) return setErrors({ photo: 'notImage' });
        setPhotoId(sentPhoto);
      }
      const result = await (mode === 'setup' ? setupProfileAction : saveProfileAction)({
        ...update(),
        ...(sentPhoto && { photoId: sentPhoto }),
      });
      if (result.ok && sentPhoto) {
        // Saved: the next pick is a new photo.
        setPhoto(null);
        setPhotoId(null);
      }
      if (!result.ok) return setErrors(result.errors);
      if (mode === 'setup') router.push(routes.home);
      else toast.show(te('saved'));
    } catch {
      setSaveFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const ageText =
    age !== null && age >= MIN_AGE
      ? t('ageHint', { range: tc(`ageRange.${ageRange(age)}`) })
      : t('ageHintEmpty');

  const birthError =
    errors.birthDate &&
    (errors.birthDate === 'tooYoung'
      ? t('errors.tooYoung', { min: MIN_AGE })
      : t('errors.birthRequired'));
  /** The three parts of her date of birth, side by side; the empty choice names each one. */
  const dateParts = [
    {
      id: 'pf-year',
      label: t('year'),
      value: year,
      options: years.map((y) => ({ value: y, label: String(y) })),
      set: (value: number) => setDate({ year: value, month, day }),
    },
    {
      id: 'pf-month',
      label: t('month'),
      value: month,
      options: Array.from({ length: 12 }, (_, i) => ({
        value: i + 1,
        label: tc(`months.m${i + 1}` as 'months.m1'),
      })),
      set: (value: number) => setDate({ year, month: value, day }),
    },
    {
      id: 'pf-day',
      label: t('day'),
      value: day,
      options: days.map((d) => ({ value: d, label: String(d) })),
      set: (value: number) => setDate({ year, month, day: value }),
    },
  ];

  const cityField = (
    <TextField
      id="pf-city"
      icon="pin"
      label={mode === 'edit' ? te('homeCity') : t('city')}
      value={city}
      onChange={(e) => setCity(e.target.value)}
      autoComplete="address-level2"
    />
  );

  return (
    <form className="fm" onSubmit={submit} noValidate>
      {mode === 'edit' && <h1 className="d2">{te('title')}</h1>}
      <FormSheet>
        <div className="fm-cols">
          <div className="fm-col">
            <FormGroup icon="user" title={te('groups.about')}>
              <div className="fm-photo">
                {photoUrl ? (
                  <span className="av lg" role="img" aria-label={displayName}>
                    {/* Her pick, before it is saved. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl} alt="" />
                  </span>
                ) : (
                  <Avatar name={displayName || '?'} photo={initial.photo} size="lg" />
                )}
                <div className="col-s">
                  <PhotoButton
                    className="btn btn-line btn-sm"
                    onPick={(file) => {
                      setPhoto(file);
                      setPhotoId(null);
                      setErrors((current) => ({ ...current, photo: undefined }));
                    }}
                  >
                    {mode === 'setup' && !photo ? t('addPhoto') : t('changePhoto')}
                  </PhotoButton>
                  <span className="hint">{t('photoWho')}</span>
                </div>
              </div>
              {errors.photo && (
                <div className="err" role="alert">
                  {t('errors.photo')}
                </div>
              )}
              {mode === 'edit' ? (
                <div className="fm-pair">
                  <TextField
                    id="pf-name"
                    label={te('name')}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    autoComplete="given-name"
                    error={errors.displayName && t('errors.displayName')}
                  />
                  {cityField}
                </div>
              ) : (
                cityField
              )}
              <TextField
                multiline
                id="pf-bio"
                label={t('bio')}
                placeholder={mode === 'setup' ? t('bioPlaceholder') : undefined}
                value={bio}
                maxLength={BIO_MAX_LENGTH}
                onChange={(e) => setBio(e.target.value)}
              />
              {mode === 'edit' && (
                <TextField
                  id="pf-needs"
                  label={te('needs')}
                  value={needs}
                  onChange={(e) => setNeeds(e.target.value)}
                />
              )}
            </FormGroup>
          </div>
          <div className="fm-col">
            <FormGroup icon="calendar" title={t('birth')}>
              <div className="col-s">
                <div className="fg3" role="group" aria-label={t('birth')}>
                  {dateParts.map((part) => (
                    <div key={part.id} className={birthError ? 'fld bad' : 'fld'}>
                      <label className="sr-only" htmlFor={part.id}>
                        {part.label}
                      </label>
                      <select
                        id={part.id}
                        value={part.value || ''}
                        onChange={(e) => {
                          part.set(Number(e.target.value));
                          setErrors((current) => ({ ...current, birthDate: undefined }));
                        }}
                        aria-invalid={birthError ? true : undefined}
                        aria-describedby="pf-birth-n"
                      >
                        <option value="">{part.label}</option>
                        {part.options.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div id="pf-birth-n">
                  {birthError ? (
                    <div className="err" role="alert">
                      {birthError}
                    </div>
                  ) : (
                    <p className="hint" aria-live="polite">
                      {age !== null && <strong>{t('age', { age })}.</strong>}
                      {age !== null && ' '}
                      {ageText}
                    </p>
                  )}
                </div>
              </div>
            </FormGroup>
            <FormGroup icon="chat" title={te('groups.languages')}>
              {languages.length > 0 && (
                <div className="row" role="group" aria-label={t('yourLanguages')}>
                  {languages.map((language) => (
                    <button
                      key={language}
                      type="button"
                      className="fm-tag"
                      aria-label={t('removeLanguage', { language })}
                      onClick={() => setLanguages(languages.filter((l) => l !== language))}
                    >
                      {language}
                      <Icon name="close" size={14} />
                    </button>
                  ))}
                </div>
              )}
              <div className={errors.languages ? 'fld bad' : 'fld'}>
                <label htmlFor="pf-lang">{t('addLanguage')}</label>
                <select
                  id="pf-lang"
                  value=""
                  aria-describedby="pf-lang-n"
                  onChange={(e) => {
                    const language = e.target.value;
                    if (language && !languages.includes(language)) {
                      setLanguages([...languages, language]);
                      setErrors({ ...errors, languages: undefined });
                    }
                  }}
                >
                  <option value="">{t('chooseLanguage')}</option>
                  {profileLanguages
                    .filter((language) => !languages.includes(language))
                    .map((language) => (
                      <option key={language} value={language}>
                        {language}
                      </option>
                    ))}
                </select>
                <div className={errors.languages ? 'err' : 'hint'} id="pf-lang-n">
                  {errors.languages ? t('errors.languages') : t('languageHint')}
                </div>
              </div>
            </FormGroup>
            {mode === 'edit' && (
              <label className="chk">
                <Checkbox
                  checked={hijab}
                  onChange={(e) => setHijab(e.target.checked)}
                  aria-describedby="pf-hijab-hint"
                />
                <span className="col-s" style={{ gap: 2 }}>
                  <span>{te('hijab')}</span>
                  <span className="hint" id="pf-hijab-hint">
                    {te('hijabHint')}
                  </span>
                </span>
              </label>
            )}
          </div>
        </div>
        <FormFoot
          note={tp('profile')}
          extra={
            <>
              <Toast message={toast.message} />
              {saveFailed && (
                <div className="err" role="alert">
                  {te('failed')}
                </div>
              )}
            </>
          }
        >
          <FlyButton
            label={saveFailed ? tc('tryAgain') : mode === 'setup' ? t('saveContinue') : tc('save')}
            long
            disabled={busy}
          />
        </FormFoot>
      </FormSheet>
    </form>
  );
}
