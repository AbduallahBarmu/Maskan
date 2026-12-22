import { describe, expect, it } from 'vitest';
import { pageHref, pageOf } from '@/lib/paging';

const rows = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('pageOf', () => {
  it('shows seven rows at a time, in order', () => {
    expect(pageOf(rows(16), undefined)).toEqual({
      rows: [1, 2, 3, 4, 5, 6, 7],
      page: 1,
      pages: 3,
      from: 1,
      to: 7,
      total: 16,
    });
    expect(pageOf(rows(16), '3')).toMatchObject({ rows: [15, 16], page: 3, from: 15, to: 16 });
  });

  it('has one page up to seven rows, and for none', () => {
    expect(pageOf(rows(7), '1')).toMatchObject({ pages: 1, from: 1, to: 7 });
    expect(pageOf(rows(8), '1').pages).toBe(2);
    expect(pageOf([], '1')).toEqual({ rows: [], page: 1, pages: 1, from: 0, to: 0, total: 0 });
  });

  it('gives the closest page for a wrong number', () => {
    expect(pageOf(rows(8), '9').page).toBe(2);
    for (const asked of ['0', '-1', 'x', '1.5', '', ['2', '3']]) {
      expect(pageOf(rows(8), asked).page).toBe(1);
    }
  });
});

describe('pageHref', () => {
  it('keeps the filters that are on, safely written', () => {
    expect(pageHref('/admin/users', { q: 'a&b', tier: undefined, city: 'Istanbul' }, 2)).toBe(
      '/admin/users?q=a%26b&city=Istanbul&page=2',
    );
  });
});
