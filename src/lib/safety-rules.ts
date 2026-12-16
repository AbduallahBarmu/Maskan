import type { TrustedContact } from '@/types/safety';
import { contactKind, normaliseContact } from './account-rules';
import { addDays } from './stay-rules';

export const MAX_TRUSTED_CONTACTS = 3;
export const CONTACT_NAME_MAX = 60;

export type ContactErrors = Partial<
  Record<'name' | 'contact', 'required' | 'tooLong' | 'format' | 'duplicate' | 'full'>
>;

/** A name and a working email or phone number, not one she already added; 3 at most. */
export function validateContact(
  name: string,
  contact: string,
  existing: TrustedContact[],
): ContactErrors {
  const errors: ContactErrors = {};
  if (existing.length >= MAX_TRUSTED_CONTACTS) errors.contact = 'full';
  if (!name.trim()) errors.name = 'required';
  else if (name.trim().length > CONTACT_NAME_MAX) errors.name = 'tooLong';
  if (!contact.trim()) errors.contact = 'required';
  else if (!contactKind(contact)) errors.contact = 'format';
  else if (existing.some((c) => normaliseContact(c.contact) === normaliseContact(contact))) {
    errors.contact = 'duplicate';
  }
  return errors;
}

/** The link closes the day after the trip ends. */
export function shareClosesOn(endDate: string): string {
  return addDays(endDate, 1);
}

export function isShareOpen(endDate: string, stopped: boolean, now: Date): boolean {
  if (stopped) return false;
  return now.getTime() < Date.parse(`${shareClosesOn(endDate)}T23:59:59Z`);
}
