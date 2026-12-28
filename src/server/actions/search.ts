'use server';

import { readSearch } from '@/features/search/filters';
import { priceCeiling } from '../services/listings';

/**
 * The top of the price slider for the city she picks in the filters, before she applies
 * them. Takes the same address the page would get, so it is checked the same way.
 */
export async function priceCeilingAction(query: string): Promise<number> {
  return priceCeiling(readSearch(new URLSearchParams(query)).place.city);
}
