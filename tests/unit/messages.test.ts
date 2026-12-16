import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import type { MessageTree } from '@/i18n/messages';

function leafKeys(tree: MessageTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leafKeys(value, `${prefix}${key}.`),
  );
}

describe('messages', () => {
  it('every message is valid ICU', () => {
    const problems: string[] = [];
    const t = createTranslator({
      locale: 'en',
      messages: en as MessageTree,
      onError: (error) => {
        // Missing values are fine here: we only check that each message parses.
        if (error.code !== 'FORMATTING_ERROR') problems.push(error.message);
      },
    });
    for (const key of leafKeys(en as MessageTree)) {
      t.markup(
        key as never,
        {
          count: 2,
          em: (chunks: string) => chunks,
        } as never,
      );
    }
    expect(problems).toEqual([]);
  });
});
