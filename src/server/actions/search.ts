'use server';

import { readSearch, toStaySearch } from '@/features/search/filters';
import { countStays, priceCeiling } from '../services/listings';

/**
 * The filter sidebar's preview before she applies it: how many stays match, and the top
 * of the price slider for the chosen city. Takes the same address the page would get, so
 * it is checked the same way.
 */
export async function previewStaysAction(
  query: string,
): Promise<{ count: number; ceiling: number }> {
  const { filters, place } = readSearch(new URLSearchParams(query));
  const [count, ceiling] = await Promise.all([
    countStays(toStaySearch(filters, place), new Date()),
    priceCeiling(place.city),
  ]);
  return { count, ceiling };
}
