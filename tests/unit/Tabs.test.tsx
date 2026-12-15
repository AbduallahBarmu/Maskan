// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Tabs } from '@/components/Tabs';
import { renderWithIntl } from '../support/i18n';

const items = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'requested', label: 'Requested' },
  { id: 'past', label: 'Past' },
] as const;

function StayTabs() {
  const [value, setValue] = useState<(typeof items)[number]['id']>('upcoming');
  return (
    <Tabs items={items} value={value} onChange={setValue} label="Stay status">
      <p>Showing {value}</p>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('marks the selected tab and shows its panel', () => {
    renderWithIntl(<StayTabs />);
    expect(screen.getByRole('tablist', { name: 'Stay status' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Upcoming' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tabpanel').textContent).toBe('Showing upcoming');
  });

  it('moves with arrow keys and wraps around', async () => {
    const user = userEvent.setup();
    renderWithIntl(<StayTabs />);
    await user.click(screen.getByRole('tab', { name: 'Upcoming' }));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement?.textContent).toBe('Requested');
    expect(screen.getByRole('tabpanel').textContent).toBe('Showing requested');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tabpanel').textContent).toBe('Showing past');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tabpanel').textContent).toBe('Showing upcoming');
  });

  it('keeps only the selected tab in the tab order', () => {
    renderWithIntl(<StayTabs />);
    const tabIndexes = screen.getAllByRole('tab').map((tab) => tab.getAttribute('tabindex'));
    expect(tabIndexes).toEqual(['0', '-1', '-1']);
  });
});
