import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Save,
  Sun,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useTheme, type ThemePreference } from '@/components/ui/ThemeProvider';
import {
  usePlacements,
  useProfile,
  useSetPrimaryPlacement,
  useToggleArchivePlacement,
  useUpdateProfile,
} from '@/features/placements/api';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const { data: profile } = useProfile();
  const { data: placements = [] } = usePlacements();
  const updateProfile = useUpdateProfile();
  const setPrimary = useSetPrimaryPlacement();
  const toggleArchive = useToggleArchivePlacement();

  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [courseProgram, setCourseProgram] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name);
    setSchoolName(profile.school_name ?? '');
    setCourseProgram(profile.course_program ?? '');
    setStudentIdNumber(profile.student_id_number ?? '');
  }, [profile]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full name cannot be blank');
      return;
    }
    try {
      await updateProfile.mutateAsync({
        full_name: fullName.trim(),
        school_name: schoolName.trim() || null,
        course_program: courseProgram.trim() || null,
        student_id_number: studentIdNumber.trim() || null,
      });
      toast.success('Profile saved');
    } catch {
      toast.error('Could not save profile right now');
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    navigate('/auth/login', { replace: true });
  };

  const initials = (fullName || user?.email || 'I')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="space-y-6">
      {/* Profile Identity Header Card */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--status-self-bg)] text-base font-semibold text-[var(--status-self-fg)]">
              {initials || 'I'}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
                {fullName.trim() || 'Profile & Settings'}
              </h1>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {user?.email ?? 'Signed-in intern'}
                {schoolName.trim() ? ` • ${schoolName.trim()}` : ' • Personal Mode'}
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </CardContent>
      </Card>

      {/* Personal Identity */}
      <Card>
        <CardContent className="p-5">
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <h2 className="text-base font-semibold">Personal &amp; School Details</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="prof-name" className="block text-sm font-medium">
                  Full Name
                </label>
                <Input
                  id="prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-school" className="block text-sm font-medium">
                  School / University
                </label>
                <Input
                  id="prof-school"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="Optional (for DTR headers)"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-course" className="block text-sm font-medium">
                  Course / Program
                </label>
                <Input
                  id="prof-course"
                  value={courseProgram}
                  onChange={(e) => setCourseProgram(e.target.value)}
                  placeholder="e.g., BS Computer Science"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-sid" className="block text-sm font-medium">
                  Student ID Number
                </label>
                <Input
                  id="prof-sid"
                  value={studentIdNumber}
                  onChange={(e) => setStudentIdNumber(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={updateProfile.isPending}>
                {updateProfile.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Placements Manager */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">OJT Placements</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Switch active placement, edit schedules, or archive completed internships.
              </p>
            </div>
            <Button size="sm" asChild className="min-h-11 px-3.5">
              <Link to="/app/placements/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Placement
              </Link>
            </Button>
          </div>

          {placements.length === 0 ? (
            <p className="rounded-[10px] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
              No placements configured yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {placements.map((placement) => (
                <li
                  key={placement.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold">{placement.company_name}</p>
                      {placement.is_primary && placement.status !== 'archived' && (
                        <span className="rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-self-fg)]">
                          Primary
                        </span>
                      )}
                      {placement.status === 'archived' && (
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          Archived
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                      {placement.title} • {placement.required_hours}h target • Started{' '}
                      {placement.start_date}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!placement.is_primary && placement.status !== 'archived' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="min-h-10"
                        onClick={() =>
                          setPrimary.mutate(placement.id, {
                            onSuccess: () => toast.success('Active placement switched'),
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Set Primary
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" asChild className="min-h-10">
                      <Link to={`/app/placements/${placement.id}/edit`}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-10"
                      onClick={() =>
                        toggleArchive.mutate(
                          { placementId: placement.id, archive: placement.status !== 'archived' },
                          {
                            onSuccess: () =>
                              toast.success(
                                placement.status === 'archived'
                                  ? 'Placement restored'
                                  : 'Placement archived',
                              ),
                          },
                        )
                      }
                    >
                      {placement.status === 'archived' ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          Archive
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-base font-semibold">Appearance</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Choose how OJT Flow looks on this device.
            </p>
          </div>
          <div
            role="group"
            aria-label="Theme preference"
            className="inline-flex rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
          >
            {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
              const active = theme === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(value)}
                  className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-[9px] px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
