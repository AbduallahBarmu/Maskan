export type MessageTree = { [key: string]: string | MessageTree };

/** Missing translations fall back to English, so a half-translated language still renders. */
export function withFallback<T extends MessageTree>(base: T, override: MessageTree): T {
  const merged: MessageTree = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const fallback = base[key];
    merged[key] =
      typeof value === 'object' && typeof fallback === 'object'
        ? withFallback(fallback, value)
        : value;
  }
  return merged as T;
}
