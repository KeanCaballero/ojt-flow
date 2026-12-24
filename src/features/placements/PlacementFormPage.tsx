import {
  calculatePlannedDailyMinutes,
  DEFAULT_TIMEZONE,
  placementCreateSchema,
  PRESET_REQUIRED_HOURS,
  SCHEDULE_PRESETS,
  toLocalDateString,
  workScheduleSchema,
  type BreakPolicy,
} from '@shared/domain';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/cn';
import { useCreatePlacement, usePlacements, useUpdatePlacement } from './api';

const WEEKDAYS = [
  { day: 0, short: 'Sun' },
  { day: 1, short: 'Mon' },
  { day: 2, short: 'Tue' },
  { day: 3, short: 'Wed' },
  { day: 4, short: 'Thu' },
  { day: 5, short: 'Fri' },
  { day: 6, short: 'Sat' },
] as const;

export function PlacementFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const { data: placements = [], isLoading } = usePlacements();
  const createPlacement = useCreatePlacement();
  const updatePlacement = useUpdatePlacement();

  const existing = useMemo(
    () => (id ? placements.find((p) => p.id === id) ?? null : null),
    [id, placements],
  );

  const todayStr = useMemo(() => toLocalDateString(new Date().toISOString(), DEFAULT_TIMEZONE), []);

  const [companyName, setCompanyName] = useState('');
  const [title, setTitle] = useState('OJT Intern');
  const [department, setDepartment] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [supervisorTitle, setSupervisorTitle] = useState('');
  const [requiredHours, setRequiredHours] = useState(486);
  const [startDate, setStartDate] = useState(todayStr);
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [makePrimary, setMakePrimary] = useState(true);

  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [scheduledStartTime, setScheduledStartTime] = useState('08:00');
  const [scheduledEndTime, setScheduledEndTime] = useState('17:00');
  const [isOvernight, setIsOvernight] = useState(false);
  const [countOvertime, setCountOvertime] = useState(false);
  const [breakPolicy, setBreakPolicy] = useState<BreakPolicy>('auto_deduct_fallback');
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState(60);
  const [dailyCapHours, setDailyCapHours] = useState('8');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) return;
    setCompanyName(existing.company_name);
    setTitle(existing.title);
    setDepartment(existing.department ?? '');
    setCompanyAddress(existing.company_address ?? '');
    setSupervisorName(existing.supervisor_name ?? '');
    setSupervisorTitle(existing.supervisor_title ?? '');
    setRequiredHours(Number(existing.required_hours));
    setStartDate(existing.start_date);
    setExpectedEndDate(existing.expected_end_date ?? '');
    setTimezone(existing.timezone);

    if (existing.activeSchedule) {
      const s = existing.activeSchedule;
      setWorkDays(s.work_days);
      setScheduledStartTime(s.scheduled_start_time.slice(0, 5));
      setScheduledEndTime(s.scheduled_end_time.slice(0, 5));
      setIsOvernight(s.is_overnight);
      setCountOvertime(s.count_overtime);
      setBreakPolicy(s.break_policy as 'auto_deduct_fallback' | 'explicit_only' | 'fixed_always');
      setDefaultBreakMinutes(s.default_break_minutes);
      setDailyCapHours(
        s.max_creditable_minutes_per_day ? String(s.max_creditable_minutes_per_day / 60) : '',
      );
    }
  }, [existing]);

  const planned = useMemo(
    () =>
      calculatePlannedDailyMinutes({
        scheduledStartTime: `${scheduledStartTime}:00`,
        scheduledEndTime: `${scheduledEndTime}:00`,
        isOvernight,
        breakPolicy,
        defaultBreakMinutes,
        autoBreakThresholdMinutes: 300,
      }),
    [scheduledStartTime, scheduledEndTime, isOvernight, breakPolicy, defaultBreakMinutes],
  );

  const toggleWorkDay = (day: number) => {
    setWorkDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const applyPreset = (presetId: string) => {
    const preset = SCHEDULE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setWorkDays([...preset.workDays]);
    setScheduledStartTime(preset.scheduledStartTime.slice(0, 5));
    setScheduledEndTime(preset.scheduledEndTime.slice(0, 5));
    setIsOvernight(preset.isOvernight);
    setBreakPolicy(preset.breakPolicy);
    setDefaultBreakMinutes(preset.defaultBreakMinutes);
    setDailyCapHours(
      preset.maxCreditableMinutesPerDay ? String(preset.maxCreditableMinutesPerDay / 60) : '',
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPlacement = placementCreateSchema.safeParse({
      companyName,
      title: title.trim() || 'OJT Intern',
      companyAddress: companyAddress.trim() || null,
      department: department.trim() || null,
      supervisorName: supervisorName.trim() || null,
      supervisorTitle: supervisorTitle.trim() || null,
      requiredHours: Number(requiredHours),
      startDate,
      expectedEndDate: expectedEndDate || null,
      timezone,
    });
    if (!parsedPlacement.success) {
      const firstErr = Object.values(parsedPlacement.error.flatten().fieldErrors).flat()[0];
      setFormError(firstErr ?? 'Check your placement details.');
      return;
    }

    const capMinutes = dailyCapHours.trim() === '' ? null : Math.round(Number(dailyCapHours) * 60);
    const parsedSchedule = workScheduleSchema.safeParse({
      effectiveFrom: startDate,
      workDays,
      scheduledStartTime: `${scheduledStartTime}:00`,
      scheduledEndTime: `${scheduledEndTime}:00`,
      isOvernight,
      breakPolicy,
      defaultBreakMinutes: Number(defaultBreakMinutes),
      autoBreakThresholdMinutes: 300,
      lateGraceMinutes: existing?.activeSchedule?.late_grace_minutes ?? 0,
      countOvertime,
      maxCreditableMinutesPerDay: capMinutes,
      roundingMinutes: 1,
    });
    if (!parsedSchedule.success) {
      const firstErr = Object.values(parsedSchedule.error.flatten().fieldErrors).flat()[0];
      setFormError(firstErr ?? 'Check your schedule configuration.');
      return;
    }

    const placementPayload = {
      companyName: parsedPlacement.data.companyName,
      title: parsedPlacement.data.title,
      companyAddress: parsedPlacement.data.companyAddress ?? null,
      department: parsedPlacement.data.department ?? null,
      supervisorName: parsedPlacement.data.supervisorName ?? null,
      supervisorTitle: parsedPlacement.data.supervisorTitle ?? null,
      requiredHours: parsedPlacement.data.requiredHours,
      startDate: parsedPlacement.data.startDate,
      expectedEndDate: parsedPlacement.data.expectedEndDate ?? null,
      timezone: parsedPlacement.data.timezone,
    };

    const schedulePayload = {
      workDays: parsedSchedule.data.workDays,
      scheduledStartTime: parsedSchedule.data.scheduledStartTime,
      scheduledEndTime: parsedSchedule.data.scheduledEndTime,
      isOvernight: parsedSchedule.data.isOvernight,
      breakPolicy: parsedSchedule.data.breakPolicy,
      defaultBreakMinutes: parsedSchedule.data.defaultBreakMinutes,
      autoBreakThresholdMinutes: parsedSchedule.data.autoBreakThresholdMinutes,
      lateGraceMinutes: parsedSchedule.data.lateGraceMinutes,
      countOvertime: parsedSchedule.data.countOvertime,
      maxCreditableMinutesPerDay: parsedSchedule.data.maxCreditableMinutesPerDay ?? null,
      roundingMinutes: parsedSchedule.data.roundingMinutes,
    };

    try {
      if (isEditing && existing) {
        await updatePlacement.mutateAsync({
          placementId: existing.id,
          scheduleId: existing.activeSchedule?.id ?? null,
          placement: placementPayload,
          schedule: schedulePayload,
        });
        toast.success('Placement updated');
      } else {
        await createPlacement.mutateAsync({
          placement: placementPayload,
          schedule: schedulePayload,
          makePrimary,
        });
        toast.success('Placement created');
      }
      navigate('/app', { replace: true });
    } catch {
      setFormError('Could not save placement right now. Please try again.');
    }
  };

  if (isEditing && isLoading) {
    return (
      <div className="h-64 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
    );
  }

  const isPending = createPlacement.isPending || updatePlacement.isPending;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Link
            to="/app/profile"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Profile &amp; Placements
          </Link>
          <h1 className="mt-1 text-[22px] font-semibold tracking-tight">
            {isEditing ? 'Edit OJT Placement' : 'New Personal OJT Placement'}
          </h1>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
        {formError && (
          <div
            role="alert"
            className="rounded-[10px] border border-[var(--status-flagged-fg)]/30 bg-[var(--status-flagged-bg)] px-4 py-3 text-sm text-[var(--status-flagged-fg)]"
          >
            {formError}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Placement Details */}
          <Card>
            <CardContent className="space-y-4 p-5">
              <h2 className="text-base font-semibold">Company &amp; Target Hours</h2>

              <div className="space-y-1.5">
                <label htmlFor="pl-company" className="block text-sm font-medium">
                  Host Company / Organization / Site
                </label>
                <Input
                  id="pl-company"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Host Company, Hospital, School, or Office"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pl-title" className="block text-sm font-medium">
                    Role / Title
                  </label>
                  <Input
                    id="pl-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pl-dept" className="block text-sm font-medium">
                    Department
                  </label>
                  <Input
                    id="pl-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pl-address" className="block text-sm font-medium">
                  Company Address (for DTR header)
                </label>
                <Input
                  id="pl-address"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Optional"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="pl-hours" className="block text-sm font-medium">
                  Required Hours
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_REQUIRED_HOURS.map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setRequiredHours(hrs)}
                      className={cn(
                        'pressable tabular-nums min-h-10 rounded-full border px-3 text-xs font-medium',
                        requiredHours === hrs
                          ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                      )}
                    >
                      {hrs}h
                    </button>
                  ))}
                </div>
                <Input
                  id="pl-hours"
                  type="number"
                  min={1}
                  max={5000}
                  step="0.5"
                  value={requiredHours}
                  onChange={(e) => setRequiredHours(Number(e.target.value))}
                  className="tabular-nums"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pl-start" className="block text-sm font-medium">
                    Start Date
                  </label>
                  <Input
                    id="pl-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pl-end" className="block text-sm font-medium">
                    Expected End Date
                  </label>
                  <Input
                    id="pl-end"
                    type="date"
                    value={expectedEndDate}
                    onChange={(e) => setExpectedEndDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pl-sup-name" className="block text-sm font-medium">
                    Supervisor Name
                  </label>
                  <Input
                    id="pl-sup-name"
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pl-sup-title" className="block text-sm font-medium">
                    Supervisor Title
                  </label>
                  <Input
                    id="pl-sup-title"
                    value={supervisorTitle}
                    onChange={(e) => setSupervisorTitle(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              {!isEditing && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={makePrimary}
                    onChange={(e) => setMakePrimary(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <span>Set as my active primary placement</span>
                </label>
              )}
            </CardContent>
          </Card>

          {/* Schedule & Break Rules */}
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Schedule &amp; Break Rules</h2>
                <span className="tabular-nums rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                  {planned.formatted} planned/day
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {SCHEDULE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="pressable hover-surface min-h-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map(({ day, short }) => {
                  const active = workDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWorkDay(day)}
                      className={cn(
                        'pressable min-h-11 rounded-[10px] border text-xs font-medium',
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                      )}
                    >
                      {short}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pl-start-time" className="block text-sm font-medium">
                    Shift Start
                  </label>
                  <Input
                    id="pl-start-time"
                    type="time"
                    value={scheduledStartTime}
                    onChange={(e) => setScheduledStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pl-end-time" className="block text-sm font-medium">
                    Shift End
                  </label>
                  <Input
                    id="pl-end-time"
                    type="time"
                    value={scheduledEndTime}
                    onChange={(e) => setScheduledEndTime(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={isOvernight}
                  onChange={(e) => setIsOvernight(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>Overnight shift (+1d business-date anchor)</span>
              </label>

              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={countOvertime}
                  onChange={(e) => setCountOvertime(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                />
                <span>
                  <span className="block font-medium text-[var(--text-primary)]">
                    Allow Make-Up / Overtime hours beyond shift end
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    Enable this if you stay past your shift end to make up (tapal) missed hours from
                    an emergency. Increase or clear the Daily Cap below to credit extra hours.
                  </span>
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pl-break-policy" className="block text-sm font-medium">
                    Break Policy
                  </label>
                  <select
                    id="pl-break-policy"
                    value={breakPolicy}
                    onChange={(e) => setBreakPolicy(e.target.value as BreakPolicy)}
                    className="min-h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="auto_deduct_fallback">Auto-deduct fallback</option>
                    <option value="explicit_only">Explicit breaks only</option>
                    <option value="fixed_always">Fixed break always</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pl-break-mins" className="block text-sm font-medium">
                    Default Break (min)
                  </label>
                  <Input
                    id="pl-break-mins"
                    type="number"
                    min={0}
                    max={240}
                    value={defaultBreakMinutes}
                    onChange={(e) => setDefaultBreakMinutes(Number(e.target.value))}
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pl-cap" className="block text-sm font-medium">
                  Daily Creditable Cap (hours, optional)
                </label>
                <Input
                  id="pl-cap"
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  value={dailyCapHours}
                  onChange={(e) => setDailyCapHours(e.target.value)}
                  placeholder="8"
                  className="tabular-nums"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" asChild>
            <Link to="/app">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {isEditing ? 'Save Changes' : 'Create Placement'}
          </Button>
        </div>
      </form>
    </div>
  );
}
