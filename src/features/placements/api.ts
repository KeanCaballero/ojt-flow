import { DEFAULT_TIMEZONE, toLocalDateString } from '@shared/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/app/auth-context';
import { getSupabaseClient } from '@/lib/supabase';
import type {
  HolidayRow,
  OnboardingPayload,
  PlacementRow,
  PlacementWithSchedule,
  ProfileRow,
  WorkScheduleRow,
} from './types';

export function useProfile() {
  const { user } = useAuth();
  return useQuery<ProfileRow | null>({
    queryKey: [user?.id, 'profile'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function usePlacements() {
  const { user } = useAuth();
  return useQuery<PlacementWithSchedule[]>({
    queryKey: [user?.id, 'placements'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data: placements, error: placementErr } = await supabase
        .from('ojt_placements')
        .select('*')
        .eq('user_id', user!.id)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });

      if (placementErr) throw placementErr;
      if (!placements || placements.length === 0) return [];

      const placementIds = placements.map((p: PlacementRow) => p.id);
      const { data: schedules, error: schedErr } = await supabase
        .from('work_schedules')
        .select('*')
        .in('placement_id', placementIds)
        .order('effective_from', { ascending: false });

      if (schedErr) throw schedErr;

      const byPlacement = new Map<string, WorkScheduleRow>();
      for (const s of schedules ?? []) {
        if (!byPlacement.has(s.placement_id)) {
          byPlacement.set(s.placement_id, s);
        }
      }

      return placements.map((p: PlacementRow) => ({
        ...p,
        activeSchedule: byPlacement.get(p.id) ?? null,
      }));
    },
  });
}

export function useUpcomingHolidays(timezone: string = DEFAULT_TIMEZONE) {
  const { user } = useAuth();
  const todayLocal = toLocalDateString(new Date().toISOString(), timezone);

  return useQuery<HolidayRow[]>({
    queryKey: [user?.id, 'holidays', 'PH', todayLocal],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('holidays')
        .select('*')
        .eq('country_code', 'PH')
        .gte('holiday_date', todayLocal)
        .order('holiday_date', { ascending: true })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useUpdateProfile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (patch: {
      full_name?: string;
      timezone?: string;
      school_name?: string | null;
      course_program?: string | null;
      student_id_number?: string | null;
    }) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('profiles').update(patch).eq('id', user!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [user?.id, 'profile'] });
    },
  });
}

export function useCompleteOnboarding() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: OnboardingPayload) => {
      const supabase = getSupabaseClient();
      const userId = user!.id;

      const { error: profileErr } = await supabase
        .from('profiles')
        .update({
          full_name: payload.profile.fullName,
          timezone: payload.profile.timezone,
          school_name: payload.profile.schoolName || null,
          course_program: payload.profile.courseProgram || null,
          student_id_number: payload.profile.studentIdNumber || null,
        })
        .eq('id', userId);
      if (profileErr) throw profileErr;

      const { data: createdPlacement, error: placementErr } = await supabase
        .from('ojt_placements')
        .insert({
          user_id: userId,
          title: payload.placement.title,
          company_name: payload.placement.companyName,
          company_address: payload.placement.companyAddress || null,
          department: payload.placement.department || null,
          supervisor_name: payload.placement.supervisorName || null,
          supervisor_email: payload.placement.supervisorEmail || null,
          supervisor_title: payload.placement.supervisorTitle || null,
          required_hours: payload.placement.requiredHours,
          start_date: payload.placement.startDate,
          expected_end_date: payload.placement.expectedEndDate || null,
          timezone: payload.placement.timezone,
          is_primary: false,
        })
        .select('id')
        .single();
      if (placementErr || !createdPlacement) throw placementErr ?? new Error('Failed to create placement');

      const { error: schedErr } = await supabase.from('work_schedules').insert({
        placement_id: createdPlacement.id,
        effective_from: payload.placement.startDate,
        work_days: payload.schedule.workDays,
        scheduled_start_time: payload.schedule.scheduledStartTime,
        scheduled_end_time: payload.schedule.scheduledEndTime,
        is_overnight: payload.schedule.isOvernight,
        break_policy: payload.schedule.breakPolicy,
        default_break_minutes: payload.schedule.defaultBreakMinutes,
        auto_break_threshold_minutes: payload.schedule.autoBreakThresholdMinutes,
        late_grace_minutes: payload.schedule.lateGraceMinutes,
        count_overtime: payload.schedule.countOvertime,
        max_creditable_minutes_per_day: payload.schedule.maxCreditableMinutesPerDay,
        rounding_minutes: payload.schedule.roundingMinutes,
      });
      if (schedErr) throw schedErr;

      const { error: rpcErr } = await supabase.rpc('set_primary_placement', {
        p_placement_id: createdPlacement.id,
      });
      if (rpcErr) throw rpcErr;

      return createdPlacement.id;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [user?.id, 'profile'] }),
        queryClient.invalidateQueries({ queryKey: [user?.id, 'placements'] }),
      ]);
    },
  });
}

export function useCreatePlacement() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      placement: OnboardingPayload['placement'];
      schedule: OnboardingPayload['schedule'];
      makePrimary: boolean;
    }) => {
      const supabase = getSupabaseClient();
      const userId = user!.id;

      const { data: created, error: createErr } = await supabase
        .from('ojt_placements')
        .insert({
          user_id: userId,
          title: params.placement.title,
          company_name: params.placement.companyName,
          company_address: params.placement.companyAddress || null,
          department: params.placement.department || null,
          supervisor_name: params.placement.supervisorName || null,
          supervisor_email: params.placement.supervisorEmail || null,
          supervisor_title: params.placement.supervisorTitle || null,
          required_hours: params.placement.requiredHours,
          start_date: params.placement.startDate,
          expected_end_date: params.placement.expectedEndDate || null,
          timezone: params.placement.timezone,
          is_primary: false,
        })
        .select('id')
        .single();
      if (createErr || !created) throw createErr ?? new Error('Failed to create placement');

      const { error: schedErr } = await supabase.from('work_schedules').insert({
        placement_id: created.id,
        effective_from: params.placement.startDate,
        work_days: params.schedule.workDays,
        scheduled_start_time: params.schedule.scheduledStartTime,
        scheduled_end_time: params.schedule.scheduledEndTime,
        is_overnight: params.schedule.isOvernight,
        break_policy: params.schedule.breakPolicy,
        default_break_minutes: params.schedule.defaultBreakMinutes,
        auto_break_threshold_minutes: params.schedule.autoBreakThresholdMinutes,
        late_grace_minutes: params.schedule.lateGraceMinutes,
        count_overtime: params.schedule.countOvertime,
        max_creditable_minutes_per_day: params.schedule.maxCreditableMinutesPerDay,
        rounding_minutes: params.schedule.roundingMinutes,
      });
      if (schedErr) throw schedErr;

      if (params.makePrimary) {
        const { error: rpcErr } = await supabase.rpc('set_primary_placement', {
          p_placement_id: created.id,
        });
        if (rpcErr) throw rpcErr;
      }

      return created.id;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [user?.id, 'placements'] });
    },
  });
}

export function useUpdatePlacement() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      placementId: string;
      scheduleId: string | null;
      placement: OnboardingPayload['placement'];
      schedule: OnboardingPayload['schedule'];
    }) => {
      const supabase = getSupabaseClient();
      const { error: placementErr } = await supabase
        .from('ojt_placements')
        .update({
          title: params.placement.title,
          company_name: params.placement.companyName,
          company_address: params.placement.companyAddress || null,
          department: params.placement.department || null,
          supervisor_name: params.placement.supervisorName || null,
          supervisor_email: params.placement.supervisorEmail || null,
          supervisor_title: params.placement.supervisorTitle || null,
          required_hours: params.placement.requiredHours,
          start_date: params.placement.startDate,
          expected_end_date: params.placement.expectedEndDate || null,
          timezone: params.placement.timezone,
        })
        .eq('id', params.placementId);
      if (placementErr) throw placementErr;

      if (params.scheduleId) {
        const { error: schedErr } = await supabase
          .from('work_schedules')
          .update({
            work_days: params.schedule.workDays,
            scheduled_start_time: params.schedule.scheduledStartTime,
            scheduled_end_time: params.schedule.scheduledEndTime,
            is_overnight: params.schedule.isOvernight,
            break_policy: params.schedule.breakPolicy,
            default_break_minutes: params.schedule.defaultBreakMinutes,
            auto_break_threshold_minutes: params.schedule.autoBreakThresholdMinutes,
            late_grace_minutes: params.schedule.lateGraceMinutes,
            count_overtime: params.schedule.countOvertime,
            max_creditable_minutes_per_day: params.schedule.maxCreditableMinutesPerDay,
            rounding_minutes: params.schedule.roundingMinutes,
          })
          .eq('id', params.scheduleId);
        if (schedErr) throw schedErr;
      } else {
        const { error: insertSchedErr } = await supabase.from('work_schedules').insert({
          placement_id: params.placementId,
          effective_from: params.placement.startDate,
          work_days: params.schedule.workDays,
          scheduled_start_time: params.schedule.scheduledStartTime,
          scheduled_end_time: params.schedule.scheduledEndTime,
          is_overnight: params.schedule.isOvernight,
          break_policy: params.schedule.breakPolicy,
          default_break_minutes: params.schedule.defaultBreakMinutes,
          auto_break_threshold_minutes: params.schedule.autoBreakThresholdMinutes,
          late_grace_minutes: params.schedule.lateGraceMinutes,
          count_overtime: params.schedule.countOvertime,
          max_creditable_minutes_per_day: params.schedule.maxCreditableMinutesPerDay,
          rounding_minutes: params.schedule.roundingMinutes,
        });
        if (insertSchedErr) throw insertSchedErr;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [user?.id, 'placements'] });
    },
  });
}

export function useSetPrimaryPlacement() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (placementId: string) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('set_primary_placement', {
        p_placement_id: placementId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [user?.id, 'placements'] });
    },
  });
}

export function useToggleArchivePlacement() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { placementId: string; archive: boolean }) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('ojt_placements')
        .update({
          status: params.archive ? 'archived' : 'active',
          ...(params.archive ? { is_primary: false } : {}),
        })
        .eq('id', params.placementId);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [user?.id, 'placements'] });
    },
  });
}
