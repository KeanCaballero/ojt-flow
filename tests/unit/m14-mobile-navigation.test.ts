import { describe, expect, it } from 'vitest';
import {
  buildQuickCommands,
  filterQuickCommands,
  getActiveTabIndex,
  getPageTitleForPath,
  TAB_LONG_PRESS_SHORTCUTS,
} from '@/components/layout/nav-commands';

describe('Mobile-native navigation commands, titles & shortcuts', () => {
  it('maps workspace paths to collapsing header titles and active floating pill indices', () => {
    expect(getPageTitleForPath('/app')).toBe('Home');
    expect(getPageTitleForPath('/app/attendance')).toBe('Attendance');
    expect(getPageTitleForPath('/app/reports')).toBe('Reports & Insights');
    expect(getPageTitleForPath('/app/placements/new')).toBe('New Placement');
    expect(getPageTitleForPath('/app/placements/abc-123/edit')).toBe('Edit Placement');

    expect(getActiveTabIndex('/app')).toBe(0);
    expect(getActiveTabIndex('/app/attendance')).toBe(1);
    expect(getActiveTabIndex('/app/journal')).toBe(2);
    expect(getActiveTabIndex('/app/reports')).toBe(3);
    expect(getActiveTabIndex('/app/profile')).toBe(4);
    expect(getActiveTabIndex('/app/org')).toBe(-1);
  });

  it('builds and filters quick commands across navigation, views, actions, and placements', () => {
    const items = buildQuickCommands({
      placements: [
        { id: '1', company_name: 'NexusLabs PH', title: 'Frontend Intern', status: 'active' },
        { id: '2', company_name: 'Old Co', title: 'Archived', status: 'archived' },
      ],
      resolvedTheme: 'light',
    });

    expect(items.some((i) => i.id === 'pl-1')).toBe(true);
    expect(items.some((i) => i.id === 'pl-2')).toBe(false);

    expect(filterQuickCommands(items, 'excel').some((i) => i.id === 'nav-reports')).toBe(true);
    expect(filterQuickCommands(items, 'calendar').some((i) => i.id === 'view-calendar')).toBe(true);
    expect(filterQuickCommands(items, 'nexuslabs').some((i) => i.id === 'pl-1')).toBe(true);
    expect(filterQuickCommands(items, 'zzzz-no-match')).toEqual([]);
  });

  it('exposes long-press deep-link shortcuts for all 5 primary bottom tabs', () => {
    expect(Object.keys(TAB_LONG_PRESS_SHORTCUTS)).toEqual([
      '/app',
      '/app/attendance',
      '/app/journal',
      '/app/reports',
      '/app/profile',
    ]);
    expect(TAB_LONG_PRESS_SHORTCUTS['/app/attendance']?.some((s) => s.to?.includes('calendar'))).toBe(
      true,
    );
    expect(TAB_LONG_PRESS_SHORTCUTS['/app/reports']?.some((s) => s.to?.includes('analytics'))).toBe(
      true,
    );
  });
});
