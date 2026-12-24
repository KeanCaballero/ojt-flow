import { Navigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { usePlacementAttendance } from '@/features/attendance/api';
import { usePlacementJournalEntries } from '@/features/journal/api';
import { usePlacements, useProfile, useUpcomingHolidays } from '@/features/placements/api';
import { DashboardView } from './DashboardView';

const SKIP_KEY = 'ojt-flow-onboarding-skipped';

function wasOnboardingSkipped(): boolean {
  try {
    return sessionStorage.getItem(SKIP_KEY) === 'true';
  } catch {
    return false;
  }
}

export function DashboardPage() {
  const { user } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const { data: placements, isLoading: placementsLoading } = usePlacements();

  const activePlacement =
    placements?.find((p) => p.is_primary && p.status !== 'archived') ??
    placements?.find((p) => p.status !== 'archived') ??
    null;

  const { data: holidays = [] } = useUpcomingHolidays(activePlacement?.timezone ?? profile?.timezone);
  const { data: attendanceBundle, isLoading: attendanceLoading } =
    usePlacementAttendance(activePlacement);
  const { data: journalEntries = [] } = usePlacementJournalEntries(activePlacement?.id ?? null);
  const todayLocalDate = attendanceBundle?.todayLocalDate ?? null;
  const hasTodayJournal = Boolean(
    todayLocalDate && journalEntries.some((e) => e.entry_date === todayLocalDate),
  );

  if (profileLoading || placementsLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-44 rounded-[10px] bg-[var(--bg-subtle)]" />
        <div className="h-56 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  if ((placements?.length ?? 0) === 0 && !wasOnboardingSkipped()) {
    return <Navigate to="/onboarding" replace />;
  }

  const fullName =
    profile?.full_name ??
    (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ??
    user?.email ??
    'Intern';

  return (
    <DashboardView
      fullName={fullName}
      activePlacement={activePlacement}
      upcomingHolidays={holidays}
      attendanceBundle={attendanceBundle ?? null}
      attendanceLoading={attendanceLoading}
      hasTodayJournal={hasTodayJournal}
    />
  );
}
