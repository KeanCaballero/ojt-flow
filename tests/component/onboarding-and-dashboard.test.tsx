import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/app/auth-context';
import { OnboardingWizard } from '@/features/onboarding/OnboardingWizard';
import { DashboardView } from '@/features/dashboard/DashboardView';
import type { HolidayRow, PlacementWithSchedule } from '@/features/placements/types';

const mockAuth: AuthContextValue = {
  user: { id: 'user-1', email: 'intern@example.com' } as AuthContextValue['user'],
  session: null,
  isLoading: false,
  signIn: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
};

function wrap(ui: React.ReactNode, initialPath = '/onboarding') {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={mockAuth}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/onboarding" element={ui} />
            <Route path="/app" element={ui} />
            <Route path="/app/placements/new" element={<div>New Placement Route</div>} />
            <Route path="/app/placements/:id/edit" element={<div>Edit Placement Route</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('M2 OnboardingWizard 3-step flow & live planned-hours preview', () => {
  it('walks through Steps 1 -> 2 -> 3 with 1-tap presets and shows live 8h 00m planned/day preview', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn().mockResolvedValue(undefined);
    const onSkip = vi.fn();

    wrap(
      <OnboardingWizard
        initialFullName="Juan Dela Cruz"
        initialTimezone="Asia/Manila"
        isSubmitting={false}
        onComplete={onComplete}
        onSkip={onSkip}
      />,
    );

    // Step 1: Profile & Timezone (school fields collapsed by default)
    expect(screen.getByRole('heading', { name: /your profile/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/school/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: Personal OJT Placement with 1-tap hours chips
    expect(screen.getByRole('heading', { name: /your ojt placement/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/company/i), 'Acme Tech PH');
    await user.click(screen.getByRole('button', { name: '486h' }));
    await user.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: Work Schedule with live planned-hours preview
    expect(screen.getByRole('heading', { name: /work schedule/i })).toBeInTheDocument();
    expect(screen.getByText(/8h 00m planned\/day/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /finish setup/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.objectContaining({ fullName: 'Juan Dela Cruz', timezone: 'Asia/Manila' }),
        placement: expect.objectContaining({ companyName: 'Acme Tech PH', requiredHours: 486 }),
        schedule: expect.objectContaining({ breakPolicy: 'auto_deduct_fallback' }),
      }),
    );
  });

  it('supports selecting any course/program from dropdown and pre-suggests required hours', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn().mockResolvedValue(undefined);

    wrap(
      <OnboardingWizard
        initialFullName="Maria Santos"
        initialTimezone="Asia/Manila"
        isSubmitting={false}
        onComplete={onComplete}
        onSkip={vi.fn()}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/course \/ program/i), 'BS Nursing (BSN)');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    expect(screen.getByLabelText(/required ojt hours/i)).toHaveValue(1000);
    await user.type(screen.getByLabelText(/company/i), 'Metro General Hospital');
    await user.click(screen.getByRole('button', { name: /continue/i }));
    await user.click(screen.getByRole('button', { name: /finish setup/i }));

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.objectContaining({
          fullName: 'Maria Santos',
          courseProgram: 'BS Nursing (BSN)',
        }),
        placement: expect.objectContaining({
          companyName: 'Metro General Hospital',
          requiredHours: 1000,
        }),
      }),
    );
  });

  it('supports custom course/program entry via Other option', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn().mockResolvedValue(undefined);

    wrap(
      <OnboardingWizard
        initialFullName="Paolo Reyes"
        initialTimezone="Asia/Manila"
        isSubmitting={false}
        onComplete={onComplete}
        onSkip={vi.fn()}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/course \/ program/i), '__other__');
    await user.type(screen.getByLabelText(/custom course or program/i), 'BS Aviation Technology');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    await user.type(screen.getByLabelText(/company/i), 'Philippine Aviation Center');
    await user.click(screen.getByRole('button', { name: /continue/i }));
    await user.click(screen.getByRole('button', { name: /finish setup/i }));

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.objectContaining({
          courseProgram: 'BS Aviation Technology',
        }),
      }),
    );
  });

  it('invokes onSkip when user clicks Skip for now', async () => {
    const user = userEvent.setup();
    const onSkip = vi.fn();

    wrap(
      <OnboardingWizard
        initialFullName="Juan"
        initialTimezone="Asia/Manila"
        isSubmitting={false}
        onComplete={vi.fn()}
        onSkip={onSkip}
      />,
    );

    await user.click(screen.getByRole('button', { name: /skip for now/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});

describe('M2 DashboardView Shift Card & empty state', () => {
  it('renders actionable empty state when user has zero placements', () => {
    wrap(
      <DashboardView
        fullName="Juan Dela Cruz"
        activePlacement={null}
        upcomingHolidays={[]}
      />,
      '/app',
    );
    expect(screen.getByRole('heading', { name: /set up your first ojt placement/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /start 60-second setup/i })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });

  it('renders Shift Card, progress summary, and upcoming PH holidays for an active placement', () => {
    const placement: PlacementWithSchedule = {
      id: 'pl-1',
      user_id: 'user-1',
      organization_id: null,
      linked_to_org_at: null,
      org_detached_at: null,
      title: 'Frontend Intern',
      company_name: 'Acme Tech PH',
      company_address: null,
      department: 'Engineering',
      supervisor_name: 'Maria Santos',
      supervisor_email: null,
      supervisor_title: 'Lead Engineer',
      required_hours: 486,
      start_date: '2026-06-01',
      expected_end_date: '2026-09-15',
      timezone: 'Asia/Manila',
      include_pre_org_in_approved: false,
      status: 'active',
      is_primary: true,
      created_at: '2026-06-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
      activeSchedule: {
        id: 'ws-1',
        placement_id: 'pl-1',
        effective_from: '2026-06-01',
        effective_to: null,
        work_days: [1, 2, 3, 4, 5],
        scheduled_start_time: '08:00:00',
        scheduled_end_time: '17:00:00',
        is_overnight: false,
        break_policy: 'auto_deduct_fallback',
        default_break_minutes: 60,
        auto_break_threshold_minutes: 300,
        late_grace_minutes: 0,
        count_overtime: false,
        max_creditable_minutes_per_day: 480,
        rounding_minutes: 1,
        created_at: '2026-06-01T00:00:00Z',
        updated_at: '2026-06-01T00:00:00Z',
      },
    };

    const holidays: HolidayRow[] = [
      {
        id: 'h-1',
        organization_id: null,
        placement_id: null,
        holiday_date: '2026-12-25',
        name: 'Christmas Day',
        holiday_type: 'regular',
        country_code: 'PH',
        created_at: '2026-01-01T00:00:00Z',
      },
    ];

    wrap(
      <DashboardView
        fullName="Juan Dela Cruz"
        activePlacement={placement}
        upcomingHolidays={holidays}
      />,
      '/app',
    );

    expect(screen.getByText('Acme Tech PH')).toBeInTheDocument();
    expect(screen.getByText(/0\.0 \/ 486 hrs/i)).toBeInTheDocument();
    expect(screen.getByText(/Christmas Day/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /time in/i })).toBeInTheDocument();
  });
});
