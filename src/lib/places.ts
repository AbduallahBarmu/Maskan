/**
 * The cities Maskan has stays in, with their country. Hosts choose one in the listing
 * editor and guests choose one on the Stays page, so a new stay can always be found.
 */
export const STAY_PLACES = [
  { city: 'Istanbul', country: 'Türkiye' },
  { city: 'Cairo', country: 'Egypt' },
  { city: 'Makkah', country: 'Saudi Arabia' },
  { city: 'London', country: 'United Kingdom' },
] as const;

export type StayCity = (typeof STAY_PLACES)[number]['city'];

export const STAY_CITIES: readonly StayCity[] = STAY_PLACES.map((place) => place.city);

export function isStayCity(city: string | undefined): city is StayCity {
  return !!city && (STAY_CITIES as readonly string[]).includes(city);
}

/** The country a stay city is in. */
export function countryOf(city: StayCity): string {
  return STAY_PLACES.find((place) => place.city === city)!.country;
}

/**
 * The street part of a one-line address written "street, neighbourhood, city"; the whole
 * line when it does not end that way.
 */
export function streetOf(address: string, neighbourhood: string, city: string): string {
  const ending = `, ${neighbourhood}, ${city}`;
  return address.endsWith(ending) && address.length > ending.length
    ? address.slice(0, -ending.length)
    : address;
}
