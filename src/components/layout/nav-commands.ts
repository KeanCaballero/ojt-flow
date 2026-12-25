export type QuickCommandGroup = 'Navigate' | 'Quick Views' | 'Actions' | 'Placements';

export interface QuickCommandItem {
  id: string;
  label: string;
  description: string;
  group: QuickCommandGroup;
  keywords: string[];
  to?: string;
  actionId?: 'toggle-theme' | 'open-switcher' | 'replay-tour' | 'switch-placement';
  placementId?: string;
}

export interface TabShortcutItem {
  id: string;
  label: string;
  to?: string;
  actionId?: 'toggle-theme' | 'replay-tour';
}

export const TAB_ROUTES = [
  { to: '/app', label: 'Home', end: true },
  { to: '/app/attendance', label: 'Attendance', end: false },
  { to: '/app/journal', label: 'Journal', end: false },
  { to: '/app/reports', label: 'Reports', end: false },
  { to: '/app/profile', label: 'Profile', end: false },
] as const;

export const TAB_LONG_PRESS_SHORTCUTS: Record<string, readonly TabShortcutItem[]> = {
  '/app': [
    { id: 'home-dashboard', label: 'Dashboard', to: '/app' },
    { id: 'home-new-placement', label: 'Add Placement', to: '/app/placements/new' },
    { id: 'home-tour', label: 'Replay App Tour', actionId: 'replay-tour' },
  ],
  '/app/attendance': [
    { id: 'att-today', label: 'Today', to: '/app/attendance?tab=today' },
    { id: 'att-history', label: 'History', to: '/app/attendance?tab=history' },
    { id: 'att-calendar', label: 'Smart Calendar', to: '/app/attendance?tab=calendar' },
  ],
  '/app/journal': [
    { id: 'jrn-editor', label: 'Write Today’s Entry', to: '/app/journal?tab=editor' },
    { id: 'jrn-entries', label: 'Past Entries', to: '/app/journal?tab=entries' },
  ],
  '/app/reports': [
    { id: 'rep-dtr', label: 'CSC-48 DTR & Exports', to: '/app/reports?view=reports' },
    { id: 'rep-analytics', label: 'Internship Analytics', to: '/app/reports?view=analytics' },
  ],
  '/app/profile': [
    { id: 'prof-reminders', label: 'Smart Reminders', to: '/app/profile#reminders' },
    { id: 'prof-data', label: 'Personal Data Center', to: '/app/profile#data-center' },
    { id: 'prof-theme', label: 'Toggle Light / Dark', actionId: 'toggle-theme' },
  ],
};

export function getPageTitleForPath(pathname: string): string {
  if (pathname === '/app' || pathname === '/app/') return 'Home';
  if (pathname.startsWith('/app/attendance')) return 'Attendance';
  if (pathname.startsWith('/app/journal')) return 'Journal';
  if (pathname.startsWith('/app/reports')) return 'Reports & Insights';
  if (pathname.startsWith('/app/org')) return 'Organization';
  if (pathname.startsWith('/app/profile') || pathname.startsWith('/app/settings')) return 'Profile';
  if (pathname === '/app/placements/new') return 'New Placement';
  if (/^\/app\/placements\/[^/]+\/edit/.test(pathname)) return 'Edit Placement';
  return 'OJT Flow';
}

export function getActiveTabIndex(pathname: string): number {
  if (pathname === '/app' || pathname === '/app/') return 0;
  if (pathname.startsWith('/app/attendance')) return 1;
  if (pathname.startsWith('/app/journal')) return 2;
  if (pathname.startsWith('/app/reports')) return 3;
  if (pathname.startsWith('/app/profile') || pathname.startsWith('/app/settings')) return 4;
  return -1;
}

export function buildQuickCommands(params: {
  placements: Array<{ id: string; company_name: string; title: string; status: string }>;
  resolvedTheme: 'light' | 'dark';
}): QuickCommandItem[] {
  const base: QuickCommandItem[] = [
    {
      id: 'nav-home',
      label: 'Home',
      description: 'Live shift card, OJT ring, & upcoming holidays',
      group: 'Navigate',
      keywords: ['dashboard', 'clock', 'time in', 'home'],
      to: '/app',
    },
    {
      id: 'nav-attendance',
      label: 'Attendance',
      description: 'Today’s punches, history, & smart calendar',
      group: 'Navigate',
      keywords: ['dtr', 'punches', 'shifts', 'history', 'attendance'],
      to: '/app/attendance?tab=today',
    },
    {
      id: 'nav-journal',
      label: 'Journal',
      description: 'Private daily accomplishments & proof photos',
      group: 'Navigate',
      keywords: ['notes', 'accomplishment', 'reflections', 'journal'],
      to: '/app/journal?tab=editor',
    },
    {
      id: 'nav-reports',
      label: 'Reports & Insights',
      description: 'CSC Form 48 PDF, Excel (.xlsx), & analytics',
      group: 'Navigate',
      keywords: ['pdf', 'csv', 'excel', 'xlsx', 'dtr', 'reports', 'export'],
      to: '/app/reports?view=reports',
    },
    {
      id: 'nav-org',
      label: 'Organization Hub',
      description: 'Optional invites, QR kiosk, & approvals',
      group: 'Navigate',
      keywords: ['company', 'supervisor', 'kiosk', 'qr', 'org', 'team'],
      to: '/app/org',
    },
    {
      id: 'nav-profile',
      label: 'Profile & Settings',
      description: 'Student info, reminders, & data center',
      group: 'Navigate',
      keywords: ['account', 'settings', 'school', 'profile'],
      to: '/app/profile',
    },
    {
      id: 'view-calendar',
      label: 'Smart OJT Calendar',
      description: 'Monthly grid with target completion milestone',
      group: 'Quick Views',
      keywords: ['calendar', 'month', 'holidays', 'target'],
      to: '/app/attendance?tab=calendar',
    },
    {
      id: 'view-history',
      label: 'Attendance History',
      description: 'Audit past shifts & adjust punches',
      group: 'Quick Views',
      keywords: ['history', 'audit', 'void', 'fix', 'past'],
      to: '/app/attendance?tab=history',
    },
    {
      id: 'view-entries',
      label: 'Past Journal Entries',
      description: 'Search saved accomplishments & tags',
      group: 'Quick Views',
      keywords: ['past', 'entries', 'journal', 'search', 'tags'],
      to: '/app/journal?tab=entries',
    },
    {
      id: 'view-analytics',
      label: 'Internship Analytics',
      description: 'Weekly hours chart, punctuality, & top skills',
      group: 'Quick Views',
      keywords: ['analytics', 'chart', 'streak', 'skills', 'punctuality'],
      to: '/app/reports?view=analytics',
    },
    {
      id: 'view-reminders',
      label: 'Smart Reminders',
      description: 'Holiday-aware alerts & .ics calendar export',
      group: 'Quick Views',
      keywords: ['reminders', 'notifications', 'ics', 'alerts'],
      to: '/app/profile#reminders',
    },
    {
      id: 'view-data-center',
      label: 'Personal Data Center',
      description: 'Full JSON backup, leave org, & delete account',
      group: 'Quick Views',
      keywords: ['privacy', 'backup', 'export', 'delete', 'data'],
      to: '/app/profile#data-center',
    },
    {
      id: 'act-add-placement',
      label: 'Add Placement',
      description: 'Create a new OJT host company & schedule',
      group: 'Actions',
      keywords: ['new', 'add', 'placement', 'company', 'internship'],
      to: '/app/placements/new',
    },
    {
      id: 'act-switch-placement',
      label: 'Switch Active Placement',
      description: 'Open placement switcher modal',
      group: 'Actions',
      keywords: ['switch', 'change', 'placement', 'company'],
      actionId: 'open-switcher',
    },
    {
      id: 'act-theme',
      label: params.resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      description: 'Toggle appearance theme for this device',
      group: 'Actions',
      keywords: ['theme', 'dark', 'light', 'mode', 'appearance'],
      actionId: 'toggle-theme',
    },
    {
      id: 'act-tour',
      label: 'Replay Quick App Tour',
      description: 'Walk through the 5-step interactive guide',
      group: 'Actions',
      keywords: ['help', 'tour', 'guide', 'tutorial'],
      actionId: 'replay-tour',
    },
  ];

  const placementCommands: QuickCommandItem[] = params.placements
    .filter((p) => p.status !== 'archived')
    .map((p) => ({
      id: `pl-${p.id}`,
      label: p.company_name,
      description: `Switch to ${p.title}`,
      group: 'Placements',
      keywords: [p.company_name, p.title, 'placement', 'switch'],
      actionId: 'switch-placement',
      placementId: p.id,
    }));

  return [...base, ...placementCommands];
}

export function filterQuickCommands(
  items: QuickCommandItem[],
  query: string,
): QuickCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    const haystack = [item.label, item.description, item.group, ...item.keywords]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
