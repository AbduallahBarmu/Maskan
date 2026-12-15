import type { Translator } from '@/i18n/types';
import { priceParts } from '@/lib/listings';
import type { ListingDraft } from '@/types/hosting';

/** "$260 a month" or "free", from a draft. */
export function draftPrice(draft: ListingDraft, t: Translator<never>): string {
  if (draft.free || !draft.amount) return t('hosting.listings.free');
  const { amount, unit } = priceParts(
    { amount: draft.amount, currency: draft.currency, period: draft.period },
    t,
  );
  return `${amount} ${unit}`;
}
