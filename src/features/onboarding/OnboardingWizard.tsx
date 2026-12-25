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
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { CourseProgramSelect } from '@/components/ui/CourseProgramSelect';
import { Input } from '@/components/ui/Input';
import type { OnboardingPayload } from '@/features/placements/types';
import { cn } from '@/lib/cn';

const WEEKDAY_LABELS = [
  { day: 0, short: 'Sun' },
  { day: 1, short: 'Mon' },
  { day: 2, short: 'Tue' },
  { day: 3, short: 'Wed' },
  { day: 4, short: 'Thu' },
  { day: 5, short: 'Fri' },
  { day: 6, short: 'Sat' },
] as const;

const COMMON_TIMEZONES = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'UTC',
] as const;

export interface OnboardingWizardProps {
  initialFullName: string;
  initialTimezone?: string;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onComplete: (payload: OnboardingPayload) => Promise<void>;
  onSkip: () => void;
}

export function OnboardingWizard({
  initialFullName,
  initialTimezone = DEFAULT_TIMEZONE,
  isSubmitting,
  errorMessage,
  onComplete,
  onSkip,
}: OnboardingWizardProps) {
  const todayStr = useMemo(() => toLocalDateString(new Date().toISOString(), initialTimezone), [initialTimezone]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 1 — Profile
  const [fullName, setFullName] = useState(initialFullName);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [showSchoolFields, setShowSchoolFields] = useState(false);
  const [schoolName, setSchoolName] = useState('');
  const [courseProgram, setCourseProgram] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');

  // Step 2 — Placement
  const [companyName, setCompanyName] = useState('');
  const [title, setTitle] = useState('OJT Intern');
  const [department, setDepartment] = useState('');
  const [requiredHours, setRequiredHours] = useState<number>(486);
  const [hoursManuallySet, setHoursManuallySet] = useState(false);
  const [startDate, setStartDate] = useState(todayStr);
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [showSupervisorFields, setShowSupervisorFields] = useState(false);
  const [supervisorName, setSupervisorName] = useState('');
  const [supervisorTitle, setSupervisorTitle] = useState('');

  // Step 3 — Schedule
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [scheduledStartTime, setScheduledStartTime] = useState('08:00');
  const [scheduledEndTime, setScheduledEndTime] = useState('17:00');
  const [isOvernight, setIsOvernight] = useState(false);
  const [breakPolicy, setBreakPolicy] = useState<BreakPolicy>('auto_deduct_fallback');
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState(60);
  const [dailyCapHours, setDailyCapHours] = useState('8');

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

  const applySchedulePreset = (presetId: string) => {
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

  const handleNextFromStep1 = () => {
    if (!fullName.trim()) {
      setStepError('Enter your full name to personalize your DTR headers.');
      return;
    }
    setStepError(null);
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    const parsed = placementCreateSchema.safeParse({
      companyName,
      title: title.trim() || 'OJT Intern',
      department: department.trim() || null,
      supervisorName: supervisorName.trim() || null,
      supervisorTitle: supervisorTitle.trim() || null,
      requiredHours: Number(requiredHours),
      startDate,
      expectedEndDate: expectedEndDate || null,
      timezone,
    });
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      setStepError(firstErr ?? 'Check your placement details and try again.');
      return;
    }
    setStepError(null);
    setStep(3);
  };

  const handleFinish = async () => {
    const capMinutes =
      dailyCapHours.trim() === '' ? null : Math.round(Number(dailyCapHours) * 60);

    const parsedSchedule = workScheduleSchema.safeParse({
      effectiveFrom: startDate,
      workDays,
      scheduledStartTime: `${scheduledStartTime}:00`,
      scheduledEndTime: `${scheduledEndTime}:00`,
      isOvernight,
      breakPolicy,
      defaultBreakMinutes: Number(defaultBreakMinutes),
      autoBreakThresholdMinutes: 300,
      lateGraceMinutes: 0,
      countOvertime: false,
      maxCreditableMinutesPerDay: capMinutes,
      roundingMinutes: 1,
    });

    if (!parsedSchedule.success) {
      const firstErr = Object.values(parsedSchedule.error.flatten().fieldErrors).flat()[0];
      setStepError(firstErr ?? 'Check your schedule configuration and try again.');
      return;
    }

    setStepError(null);
    await onComplete({
      profile: {
        fullName: fullName.trim(),
        timezone,
        schoolName: schoolName.trim() || null,
        courseProgram: courseProgram.trim() || null,
        studentIdNumber: studentIdNumber.trim() || null,
      },
      placement: {
        companyName: companyName.trim(),
        title: title.trim() || 'OJT Intern',
        department: department.trim() || null,
        supervisorName: supervisorName.trim() || null,
        supervisorTitle: supervisorTitle.trim() || null,
        requiredHours: Number(requiredHours),
        startDate,
        expectedEndDate: expectedEndDate || null,
        timezone,
      },
      schedule: {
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
      },
    });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[var(--text-primary)]">
      <div className="mx-auto max-w-[580px] space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-semibold leading-tight">OJT Flow</p>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">Step {step} of 3</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-self-fg)] sm:inline-flex">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Private by default
            </span>
            <Button variant="ghost" size="sm" onClick={onSkip} className="min-h-11">
              Skip for now
            </Button>
          </div>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-3 gap-2" aria-label="Onboarding progress">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={cn(
                'h-1.5 rounded-full transition-colors duration-200',
                idx <= step ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-hairline)]',
              )}
            />
          ))}
        </div>

        <Card>
          <CardContent className="space-y-5 p-5 sm:p-7">
            {(stepError || errorMessage) && (
              <div
                role="alert"
                className="rounded-[10px] border border-[var(--status-flagged-fg)]/30 bg-[var(--status-flagged-bg)] px-3.5 py-2.5 text-sm text-[var(--status-flagged-fg)]"
              >
                {stepError ?? errorMessage}
              </div>
            )}

            {step === 1 && (
              <div key="ob-step-1" className="animate-panel-in space-y-4">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Your profile</h1>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Used on your personal dashboard and printable DTR headers.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onb-name" className="block text-sm font-medium">
                    Full name
                  </label>
                  <Input
                    id="onb-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Juan Dela Cruz"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onb-course" className="block text-sm font-medium">
                    Course / Program
                  </label>
                  <CourseProgramSelect
                    id="onb-course"
                    value={courseProgram}
                    onChange={(nextValue, suggestedHours) => {
                      setCourseProgram(nextValue);
                      if (suggestedHours && !hoursManuallySet) {
                        setRequiredHours(suggestedHours);
                      }
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onb-tz" className="block text-sm font-medium">
                    Default timezone
                  </label>
                  <select
                    id="onb-tz"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="min-h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)]"
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz === 'Asia/Manila' ? 'Asia/Manila (Philippines, UTC+8)' : tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                  <button
                    type="button"
                    onClick={() => setShowSchoolFields((s) => !s)}
                    className="flex min-h-11 w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-[var(--text-secondary)]"
                  >
                    <span>Add school &amp; student ID for DTR headers (optional)</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 transition-transform duration-150',
                        showSchoolFields && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {showSchoolFields && (
                    <div className="grid gap-3 border-t border-[var(--border-hairline)] p-3.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="onb-school" className="block text-xs font-medium">
                          School / University
                        </label>
                        <Input
                          id="onb-school"
                          value={schoolName}
                          onChange={(e) => setSchoolName(e.target.value)}
                          placeholder="e.g., University / College Name"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="onb-student-id" className="block text-xs font-medium">
                          Student ID
                        </label>
                        <Input
                          id="onb-student-id"
                          value={studentIdNumber}
                          onChange={(e) => setStudentIdNumber(e.target.value)}
                          placeholder="e.g., 2023-00123"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <Button onClick={handleNextFromStep1} className="w-full">
                  Continue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}

            {step === 2 && (
              <div key="ob-step-2" className="animate-panel-in space-y-4">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Your OJT placement</h1>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Private to you — no company account required.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onb-company" className="block text-sm font-medium">
                    Host company / organization / site
                  </label>
                  <Input
                    id="onb-company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Host Company, Hospital, School, or Office"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="onb-role" className="block text-sm font-medium">
                      Role / title
                    </label>
                    <Input
                      id="onb-role"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., OJT Intern, Student Nurse, Trainee"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="onb-dept" className="block text-sm font-medium">
                      Department (optional)
                    </label>
                    <Input
                      id="onb-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., Finance, Nursing, Operations, IT"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="onb-hours" className="block text-sm font-medium">
                    Required OJT hours
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_REQUIRED_HOURS.map((hrs) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => {
                          setRequiredHours(hrs);
                          setHoursManuallySet(true);
                        }}
                        className={cn(
                          'pressable tabular-nums min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors',
                          requiredHours === hrs
                            ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover-surface',
                        )}
                      >
                        {hrs}h
                      </button>
                    ))}
                  </div>
                  <Input
                    id="onb-hours"
                    type="number"
                    min={1}
                    max={5000}
                    step="0.5"
                    value={requiredHours}
                    onChange={(e) => {
                      setRequiredHours(Number(e.target.value));
                      setHoursManuallySet(true);
                    }}
                    className="tabular-nums"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="onb-start" className="block text-sm font-medium">
                      Start date
                    </label>
                    <Input
                      id="onb-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="onb-end" className="block text-sm font-medium">
                      Expected end date (optional)
                    </label>
                    <Input
                      id="onb-end"
                      type="date"
                      value={expectedEndDate}
                      onChange={(e) => setExpectedEndDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                  <button
                    type="button"
                    onClick={() => setShowSupervisorFields((s) => !s)}
                    className="flex min-h-11 w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-[var(--text-secondary)]"
                  >
                    <span>Supervisor name for DTR signature block (optional)</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 transition-transform duration-150',
                        showSupervisorFields && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {showSupervisorFields && (
                    <div className="grid gap-3 border-t border-[var(--border-hairline)] p-3.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="onb-sup-name" className="block text-xs font-medium">
                          Supervisor name
                        </label>
                        <Input
                          id="onb-sup-name"
                          value={supervisorName}
                          onChange={(e) => setSupervisorName(e.target.value)}
                          placeholder="e.g., Maria Santos"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="onb-sup-title" className="block text-xs font-medium">
                          Title / position
                        </label>
                        <Input
                          id="onb-sup-title"
                          value={supervisorTitle}
                          onChange={(e) => setSupervisorTitle(e.target.value)}
                          placeholder="e.g., Immediate Supervisor / Clinical Instructor"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2.5 pt-1">
                  <Button variant="secondary" onClick={() => setStep(1)} className="flex-1">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button onClick={handleNextFromStep2} className="flex-1">
                    Continue
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div key="ob-step-3" className="animate-panel-in space-y-4">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Work schedule &amp; breaks</h1>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Sets how your daily rendered hours and lunch breaks are calculated.
                  </p>
                </div>

                {/* Quick Schedule Presets */}
                <div className="flex flex-wrap gap-2">
                  {SCHEDULE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applySchedulePreset(preset.id)}
                      className="pressable hover-surface min-h-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Work Days */}
                <div className="space-y-1.5">
                  <p className="text-sm font-medium">Work days</p>
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAY_LABELS.map(({ day, short }) => {
                      const active = workDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleWorkDay(day)}
                          className={cn(
                            'pressable min-h-11 rounded-[10px] border text-xs font-medium transition-colors',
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
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="onb-start-time" className="block text-sm font-medium">
                      Shift start
                    </label>
                    <Input
                      id="onb-start-time"
                      type="time"
                      value={scheduledStartTime}
                      onChange={(e) => setScheduledStartTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="onb-end-time" className="block text-sm font-medium">
                      Shift end
                    </label>
                    <Input
                      id="onb-end-time"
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
                  <span>Overnight shift (ends on the next calendar day)</span>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="onb-break-policy" className="block text-sm font-medium">
                      Break policy
                    </label>
                    <select
                      id="onb-break-policy"
                      value={breakPolicy}
                      onChange={(e) => setBreakPolicy(e.target.value as BreakPolicy)}
                      className="min-h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      <option value="auto_deduct_fallback">Auto-deduct if no break logged</option>
                      <option value="explicit_only">Explicit break punches only</option>
                      <option value="fixed_always">Always deduct fixed break</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="onb-break-mins" className="block text-sm font-medium">
                      Default break (minutes)
                    </label>
                    <Input
                      id="onb-break-mins"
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
                  <label htmlFor="onb-daily-cap" className="block text-sm font-medium">
                    Daily creditable cap in hours (optional)
                  </label>
                  <Input
                    id="onb-daily-cap"
                    type="number"
                    min={1}
                    max={24}
                    step="0.5"
                    value={dailyCapHours}
                    onChange={(e) => setDailyCapHours(e.target.value)}
                    placeholder="8 (leave blank for no daily cap)"
                    className="tabular-nums"
                  />
                </div>

                {/* Live Planned Hours Preview */}
                <div className="flex items-center justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">Calculated daily schedule</p>
                    <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                      {planned.formatted} planned/day
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                    {workDays.length} days/wk
                  </span>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <Button variant="secondary" onClick={() => setStep(2)} className="flex-1">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    disabled={isSubmitting}
                    onClick={() => void handleFinish()}
                    className="flex-1"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    )}
                    Finish Setup
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
