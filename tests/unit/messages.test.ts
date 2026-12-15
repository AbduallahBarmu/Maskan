import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import type { MessageTree } from '@/i18n/messages';

function leafKeys(tree: MessageTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leafKeys(value, `${prefix}${key}.`),
  );
}

describe('messages', () => {
  it('has no Arabic key that English lacks', () => {
    const english = new Set(leafKeys(en));
    expect(leafKeys(ar).filter((key) => !english.has(key))).toEqual([]);
  });

  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)('every %s message is valid ICU', (locale, messages) => {
    const problems: string[] = [];
    const t = createTranslator({
      locale,
      messages: messages as MessageTree,
      onError: (error) => {
        // Missing values are fine here: we only check that each message parses.
        if (error.code !== 'FORMATTING_ERROR') problems.push(error.message);
      },
    });
    for (const key of leafKeys(messages as MessageTree)) {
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
