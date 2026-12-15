import type { createTranslator, Messages, NamespaceKeys, NestedKeyOf } from 'next-intl';

export type Namespace = NamespaceKeys<Messages, NestedKeyOf<Messages>>;

/**
 * A translator for one namespace. `useTranslations` (client) and `getTranslations`
 * (server) both return this, so helpers in `src/lib` can take either.
 */
export type Translator<NS extends Namespace> = ReturnType<typeof createTranslator<Messages, NS>>;
