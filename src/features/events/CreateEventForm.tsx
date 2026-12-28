'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/Checkbox';
import { ChoiceChips } from '@/components/ChoiceChips';
import { FormGroup } from '@/components/FormGroup';
import { FormSheet } from '@/components/FormSheet';
import { FlyButton } from '@/components/FlyButton';
import { Icon, type IconName } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { validateEvent, type EventErrors } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import { photoProblem } from '@/lib/photo-rules';
import {
  createEventAction,
  editEventAction,
  startEventPictureAction,
} from '@/server/actions/events';
import type { EventCategory, EventInput } from '@/types/event';
import { PicturePicker, type Picked } from './PicturePicker';

const categories: EventCategory[] = ['walk', 'study', 'craft', 'social'];
const categoryIcons: Record<EventCategory, IconName> = {
  walk: 'walk',
  study: 'book',
  craft: 'edit',
  social: 'cup',
};
const languageOptions = ['Arabic', 'English', 'Turkish', 'French', 'Urdu'];

/** Sends one new picture to storage; its id goes with the event. */
async function sendPicture(file: File): Promise<string | null> {
  const start = await startEventPictureAction({ type: file.type, size: file.size });
  if (!start.ok) return null;
  const res = await fetch(start.target.url, {
    method: 'PUT',
    headers: start.target.headers,
    body: file,
  });
  return res.ok ? start.id : null;
}

/** Creates an event, or with `editing` changes one she organizes and goes back to it. */
export function CreateEventForm({
  today,
  editing,
}: {
  today: string;
  editing?: { id: string; input: EventInput };
}) {
  const t = useTranslations('events');
  const router = useRouter();
  const start = editing?.input;
  const [title, setTitle] = useState(start?.title ?? '');
  const [date, setDate] = useState(start?.date ?? '');
  const [startTime, setStartTime] = useState(start?.startTime ?? '');
  const [area, setArea] = useState(start?.area ?? '');
  const [meetingPoint, setMeetingPoint] = useState(start?.meetingPoint ?? '');
  const [capacity, setCapacity] = useState(start ? String(start.capacity) : '');
  const [price, setPrice] = useState(start?.price != null ? String(start.price) : '');
  const [category, setCategory] = useState<EventCategory>(start?.category ?? 'walk');
  const [languages, setLanguages] = useState<string[]>(start?.languages ?? ['Arabic']);
  const [who, setWho] = useState<'anyone' | 'approve'>(start?.approval ? 'approve' : 'anyone');
  const [description, setDescription] = useState(start?.description ?? '');
  const [venueConfirmed, setVenueConfirmed] = useState(start?.venueConfirmed ?? false);
  const saved = (id: string | null | undefined): Picked =>
    editing && id ? { id, src: `/api/event-pictures/${editing.id}/${id}` } : {};
  const [card, setCard] = useState<Picked>(() => saved(start?.pictures?.card));
  const [banner, setBanner] = useState<Picked>(() => saved(start?.pictures?.banner));
  const [errors, setErrors] = useState<EventErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [created, setCreated] = useState<{ id: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (created) {
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    }
  }, [created]);

  const err = (key: keyof EventErrors) => {
    const e = errors[key];
    if (!e) return undefined;
    if (key === 'capacity') {
      return t(e === 'belowGoing' ? 'form.errors.belowGoing' : 'form.errors.capacity');
    }
    if (key === 'price') return t('form.errors.price');
    if (key === 'venue') return t('form.errors.venue');
    if (key === 'pictures') return t('form.errors.pictures');
    return t(`form.errors.${e === 'past' ? 'past' : 'required'}`);
  };

  const pick = (set: (picked: Picked) => void) => (next: Picked) => {
    const bad = next.file && photoProblem(next.file, 0) !== null;
    setErrors((current) => ({ ...current, pictures: bad ? 'required' : undefined }));
    if (!bad) set(next);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: EventInput = {
      title,
      date,
      startTime,
      area,
      meetingPoint,
      capacity: capacity === '' ? NaN : Number(capacity),
      price: price.trim() === '' ? null : Number(price),
      approval: who === 'approve',
      description,
      category,
      languages: languages.length > 0 ? languages : ['Arabic'],
      venueConfirmed,
    };
    const found = validateEvent(input, today);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailed(false);
    try {
      // Sent again on every try: a save that is refused clears what was sent before.
      for (const [place, picked] of [
        ['card', card],
        ['banner', banner],
      ] as const) {
        const id = picked.file ? await sendPicture(picked.file) : (picked.id ?? null);
        if (picked.file && !id) return setErrors({ pictures: 'required' });
        input.pictures = { ...input.pictures, [place]: id };
      }
      if (editing) {
        const result = await editEventAction(editing.id, input);
        if (result.ok) router.push(routes.event(editing.id));
        else if (result.reason === 'invalid') setErrors(result.errors);
        else setFailed(true);
        return;
      }
      const result = await createEventAction(input);
      if (result.ok) setCreated({ id: result.id });
      else if (result.reason === 'invalid') setErrors(result.errors);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="narrow col">
        <h1 className="d2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {t('detail.reviewTitle')}
        </h1>
        <span>
          <span className="tag tag-gold">{t('detail.reviewTag')}</span>
        </span>
        <p>{t('detail.reviewBody')}</p>
        <div className="row">
          <Link className="btn btn-teal" href={routes.event(created.id)}>
            {t('view')}
          </Link>
          <Link className="btn btn-line" href={routes.events}>
            {t('detail.back')}
          </Link>
        </div>
      </div>
    );
  }

  const pictureProps = { category, startTime };

  return (
    <form className="fm" onSubmit={submit} noValidate>
      <h1 className="d2">{t(editing ? 'form.editTitle' : 'form.title')}</h1>
      <FormSheet>
        <div className="fm-cols">
          <div className="fm-col">
            <FormGroup icon="edit" title={t('form.groups.about')}>
              <TextField
                id="ev-title"
                label={t('form.name')}
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                error={err('title')}
              />
              <ChoiceChips
                label={t('form.category')}
                options={categories.map((value) => ({
                  value,
                  label: t(`form.categories.${value}`),
                  icon: categoryIcons[value],
                }))}
                value={category}
                onChange={setCategory}
              />
              <TextField
                multiline
                id="ev-description"
                label={t('form.description')}
                value={description}
                maxLength={1000}
                onChange={(e) => setDescription(e.target.value)}
              />
            </FormGroup>
            <FormGroup icon="image" title={t('form.groups.pictures')}>
              <div className="pp-row">
                <PicturePicker
                  place="card"
                  picked={card}
                  onChange={pick(setCard)}
                  {...pictureProps}
                />
                <PicturePicker
                  place="banner"
                  picked={banner}
                  onChange={pick(setBanner)}
                  {...pictureProps}
                />
              </div>
              {errors.pictures ? (
                <div className="err" role="alert">
                  {err('pictures')}
                </div>
              ) : (
                <p className="hint">{t('form.pictures.hint')}</p>
              )}
            </FormGroup>
          </div>
          <div className="fm-col">
            <FormGroup icon="pin" title={t('form.groups.when')}>
              <div className="fm-pair">
                <TextField
                  id="ev-date"
                  type="date"
                  label={t('form.date')}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  error={err('date')}
                />
                <TextField
                  id="ev-time"
                  type="time"
                  label={t('form.startTime')}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  error={err('startTime')}
                />
              </div>
              <TextField
                id="ev-area"
                icon="map"
                label={t('form.area')}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                error={err('area')}
              />
              <TextField
                id="ev-point"
                icon="lock"
                label={t('form.meetingPoint')}
                value={meetingPoint}
                onChange={(e) => setMeetingPoint(e.target.value)}
                hint={t('form.meetingHint')}
                error={err('meetingPoint')}
              />
            </FormGroup>
            <FormGroup icon="users" title={t('form.groups.who')}>
              <div className="fm-pair">
                <TextField
                  id="ev-capacity"
                  icon="user"
                  type="number"
                  min={1}
                  max={200}
                  label={t('form.capacity')}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  error={err('capacity')}
                />
                <TextField
                  id="ev-price"
                  icon="coin"
                  type="number"
                  min={1}
                  label={t('form.price')}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  hint={t('form.priceHint')}
                  error={err('price')}
                />
              </div>
              <ChoiceChips
                label={t('form.who')}
                options={[
                  { value: 'anyone', label: t('form.whoOptions.anyone'), icon: 'shield' },
                  { value: 'approve', label: t('form.whoOptions.approve'), icon: 'check' },
                ]}
                value={who}
                onChange={setWho}
              />
              <fieldset className="fm-set">
                <legend className="lbl">{t('form.languages')}</legend>
                <div className="row">
                  {languageOptions.map((lang) => {
                    const on = languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        className={on ? 'chip on' : 'chip'}
                        aria-pressed={on}
                        onClick={() =>
                          setLanguages(
                            on ? languages.filter((l) => l !== lang) : [...languages, lang],
                          )
                        }
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </FormGroup>
          </div>
        </div>
        <div className="fm-foot">
          <div className="fm-say">
            <label className="chk">
              <Checkbox
                checked={venueConfirmed}
                onChange={(e) => setVenueConfirmed(e.target.checked)}
                aria-invalid={errors.venue ? true : undefined}
              />
              <span>{t('form.venue')}</span>
            </label>
            {errors.venue && (
              <div className="err" role="alert">
                {err('venue')}
              </div>
            )}
            <p className="fm-note">
              <Icon name="shield" size={20} />
              {t(editing ? 'form.editReviewNote' : 'form.reviewNote')}
            </p>
            {failed && (
              <div className="err" role="alert">
                {t('detail.failed')}
              </div>
            )}
          </div>
          <FlyButton label={t(editing ? 'form.save' : 'form.send')} long disabled={busy} />
        </div>
      </FormSheet>
    </form>
  );
}
