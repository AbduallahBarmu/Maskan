'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { TextField } from '@/components/TextField';
import { MAX_TRUSTED_CONTACTS, type ContactErrors } from '@/lib/safety-rules';
import { addContactAction, removeContactAction } from '@/server/actions/safety';
import type { TrustedContact } from '@/types/safety';

/** Her trusted contacts: remove any, add until there are 3. */
export function ContactsManager({ contacts }: { contacts: TrustedContact[] }) {
  const t = useTranslations('safety.contacts');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [errors, setErrors] = useState<ContactErrors>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const full = contacts.length >= MAX_TRUSTED_CONTACTS;

  async function add() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await addContactAction(name, contact);
      if (result.ok) {
        setName('');
        setContact('');
        setErrors({});
      } else setErrors(result.errors);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await removeContactAction(id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const nameError =
    errors.name === 'required'
      ? t('errors.nameRequired')
      : errors.name === 'tooLong'
        ? t('errors.nameTooLong')
        : undefined;
  const contactError =
    errors.contact === 'required'
      ? t('errors.contactRequired')
      : errors.contact === 'format'
        ? t('errors.contactFormat')
        : errors.contact === 'duplicate'
          ? t('errors.duplicate')
          : errors.contact === 'full'
            ? t('errors.full')
            : undefined;

  return (
    <>
      <section className="card" aria-label={t('title')}>
        {contacts.length === 0 && <p className="muted">{t('none')}</p>}
        {contacts.map((c) => (
          <div key={c.id} className="li">
            <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 180 }}>
              <span className="strong">{c.name}</span>
              <span className="muted">{c.contact}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busy}
              aria-label={t('removeLabel', { name: c.name })}
              onClick={() => void remove(c.id)}
            >
              {t('remove')}
            </button>
          </div>
        ))}
      </section>
      {full ? (
        <p className="card">{t('full')}</p>
      ) : (
        <form
          className="card"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <h2 className="t2">{t('addTitle')}</h2>
          <TextField
            id="contact-name"
            label={t('name')}
            hint={t('nameHint')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
          />
          <TextField
            id="contact-detail"
            label={t('contact')}
            hint={t('contactHint')}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            error={contactError}
          />
          {failed && (
            <div className="err" role="alert">
              {t('failed')}
            </div>
          )}
          <div>
            <button type="submit" className="btn btn-teal" disabled={busy}>
              {t('add')}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
