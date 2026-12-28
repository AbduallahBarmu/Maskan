'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Checkbox } from '@/components/Checkbox';
import { ChoiceChips } from '@/components/ChoiceChips';
import { TextField } from '@/components/TextField';
import { FormGroup } from '@/components/FormGroup';
import { FormSheet } from '@/components/FormSheet';
import { FlyButton } from '@/components/FlyButton';
import { Icon, type IconName } from '@/components/Icon';
import { PLAN_DESCRIPTION_MAX, validatePlan, type PlanErrors } from '@/lib/plan-rules';
import { routes } from '@/lib/routes';
import { editPlanAction, postPlanAction } from '@/server/actions/plans';
import { purposeIcons, transportIcons } from './icons';
import type { PlanInput, PlanPurpose, PlanVisibility, Transport } from '@/types/plan';

const purposes: PlanPurpose[] = [
  'tourism',
  'umrah',
  'ziyarah',
  'relocation',
  'study',
  'family',
  'other',
];
const transports: Transport[] = ['flight', 'bus', 'train', 'car'];
const visibilities: PlanVisibility[] = ['all', 'cities', 'link'];
const visibilityIcons: Record<PlanVisibility, IconName> = {
  all: 'shield',
  cities: 'pin',
  link: 'lock',
};

/** Posts a plan, or with `editing` changes one she posted and goes back to it. */
export function PostPlanForm({
  today,
  editing,
}: {
  today: string;
  editing?: { id: string; input: PlanInput };
}) {
  const t = useTranslations('plans');
  const router = useRouter();
  const start = editing?.input;
  const [from, setFrom] = useState(start?.route[0] ?? '');
  const [to, setTo] = useState<string[]>(start ? start.route.slice(1) : ['']);
  const [startDate, setStartDate] = useState(start?.startDate ?? '');
  const [endDate, setEndDate] = useState(start?.endDate ?? '');
  const [purpose, setPurpose] = useState<PlanPurpose | undefined>(start?.purpose);
  const [transport, setTransport] = useState<Transport | undefined>(start?.transport);
  const [companions, setCompanions] = useState(start?.companions ?? true);
  const [meetups, setMeetups] = useState(start?.meetups ?? true);
  const [places, setPlaces] = useState(start?.places ?? 3);
  const [description, setDescription] = useState(start?.description ?? '');
  const [visibility, setVisibility] = useState<PlanVisibility>(start?.visibility ?? 'all');
  const [errors, setErrors] = useState<PlanErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [posted, setPosted] = useState<{ id: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (posted) {
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    }
  }, [posted]);

  const err = (key: keyof PlanErrors, choose = false) => {
    const e = errors[key];
    if (!e) return undefined;
    return e === 'required' && choose ? t('form.errors.choose') : t(`form.errors.${e}`);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: PlanInput = {
      route: [from, ...to],
      startDate,
      endDate,
      purpose,
      transport,
      companions,
      meetups,
      description,
      visibility,
      places,
    };
    const found = validatePlan(input, today);
    // A plan already under way keeps its start date.
    if (found.startDate === 'past' && startDate === start?.startDate) delete found.startDate;
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailed(false);
    try {
      if (editing) {
        const result = await editPlanAction(editing.id, input);
        if (result.ok) router.push(routes.plan(editing.id));
        else if (result.reason === 'invalid') setErrors(result.errors);
        else setFailed(true);
        return;
      }
      const result = await postPlanAction(input);
      if (result.ok) setPosted({ id: result.id });
      else if (result.reason === 'invalid') setErrors(result.errors);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (posted) {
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
          <Link className="btn btn-teal" href={routes.plan(posted.id)}>
            {t('form.manage')}
          </Link>
          <Link className="btn btn-line" href={routes.plans}>
            {t('form.back')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="fm" onSubmit={submit} noValidate>
      <h1 className="d2">{t(editing ? 'form.editTitle' : 'form.title')}</h1>
      <FormSheet>
        <div className="fm-cols">
          <div className="fm-col">
            <FormGroup icon="map" title={t('form.groups.route')}>
              <TextField
                id="plan-from"
                icon="pin"
                label={t('form.from')}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                error={err('from')}
              />
              <div className="col-s">
                {to.map((city, i) => (
                  <div key={i} className="fm-city">
                    <div style={{ flex: 1 }}>
                      <TextField
                        id={`plan-to-${i}`}
                        icon="flag"
                        label={i === 0 ? t('form.to') : `${t('form.to')} ${i + 1}`}
                        value={city}
                        onChange={(e) => setTo(to.map((c, j) => (j === i ? e.target.value : c)))}
                        hint={i === to.length - 1 ? t('form.toHint') : undefined}
                        error={i === 0 ? err('to') : undefined}
                      />
                    </div>
                    {to.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={t('form.removeCity', { city: city || `${i + 1}` })}
                        onClick={() => setTo(to.filter((_, j) => j !== i))}
                      >
                        <Icon name="close" />
                      </button>
                    )}
                  </div>
                ))}
                {to.length < 6 && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-line btn-sm"
                      onClick={() => setTo([...to, ''])}
                    >
                      {t('form.addCity')}
                    </button>
                  </div>
                )}
              </div>
              <div className="fm-pair">
                <TextField
                  id="plan-start"
                  type="date"
                  min={today}
                  label={t('form.startDate')}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  error={err('startDate')}
                />
                <TextField
                  id="plan-end"
                  type="date"
                  min={startDate || today}
                  label={t('form.endDate')}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  error={err('endDate')}
                />
              </div>
            </FormGroup>
            <FormGroup icon="edit" title={t('form.groups.more')}>
              <TextField
                multiline
                id="plan-description"
                label={t('form.description')}
                value={description}
                maxLength={PLAN_DESCRIPTION_MAX + 50}
                onChange={(e) => setDescription(e.target.value)}
                error={err('description')}
              />
            </FormGroup>
          </div>
          <div className="fm-col">
            <FormGroup icon="globe" title={t('form.groups.how')}>
              <ChoiceChips
                label={t('form.purpose')}
                options={purposes.map((value) => ({
                  value,
                  label: t(`purposes.${value}`),
                  icon: purposeIcons[value],
                }))}
                value={purpose}
                onChange={setPurpose}
                error={err('purpose', true)}
              />
              <ChoiceChips
                label={t('form.transport')}
                options={transports.map((value) => ({
                  value,
                  label: t(`transports.${value}`),
                  icon: transportIcons[value],
                }))}
                value={transport}
                onChange={setTransport}
                error={err('transport', true)}
              />
            </FormGroup>
            <FormGroup icon="users" title={t('form.groups.who')}>
              <div>
                <label className="chk">
                  <Checkbox
                    checked={companions}
                    onChange={(e) => setCompanions(e.target.checked)}
                  />
                  <span>{t('form.companions')}</span>
                </label>
                <label className="chk">
                  <Checkbox checked={meetups} onChange={(e) => setMeetups(e.target.checked)} />
                  <span>{t('form.meetups')}</span>
                </label>
              </div>
              <TextField
                id="plan-places"
                icon="user"
                type="number"
                min={1}
                max={10}
                label={t('form.places')}
                value={places}
                onChange={(e) => setPlaces(Number(e.target.value))}
                error={err('places')}
              />
              <ChoiceChips
                label={t('form.visibility')}
                options={visibilities.map((value) => ({
                  value,
                  label: t(`form.visibilities.${value}`),
                  icon: visibilityIcons[value],
                }))}
                value={visibility}
                onChange={setVisibility}
              />
            </FormGroup>
          </div>
        </div>
        <div className="fm-foot">
          <div className="fm-say">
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
          {editing ? (
            <button type="submit" className="btn btn-teal" disabled={busy}>
              {t('form.save')}
            </button>
          ) : (
            <FlyButton label={t('form.publish')} long disabled={busy} />
          )}
        </div>
      </FormSheet>
    </form>
  );
}
