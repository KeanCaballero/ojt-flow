import type { ReportType } from '@shared/domain';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/app/auth-context';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

export type ReportTemplateRow = Database['public']['Tables']['report_templates']['Row'];

export interface FallbackReportTemplate {
  id: string;
  name: string;
  report_type: ReportType;
  headerTitle: string;
  is_system_default: boolean;
}

export const SYSTEM_FALLBACK_TEMPLATES: readonly FallbackReportTemplate[] = [
  {
    id: 'sys-dtr-csc48',
    name: 'PH OJT Daily Time Record (CSC Form 48 Style)',
    report_type: 'dtr_csc48',
    headerTitle: 'DAILY TIME RECORD (OJT)',
    is_system_default: true,
  },
  {
    id: 'sys-dtr-standard',
    name: 'Standard Multi-Session DTR',
    report_type: 'dtr_standard',
    headerTitle: 'INTERNSHIP ATTENDANCE RECORD',
    is_system_default: true,
  },
  {
    id: 'sys-weekly-acc',
    name: 'PH Weekly Accomplishment Report',
    report_type: 'weekly_accomplishment',
    headerTitle: 'WEEKLY OJT ACCOMPLISHMENT REPORT',
    is_system_default: true,
  },
  {
    id: 'sys-monthly-sum',
    name: 'Monthly OJT Summary Report',
    report_type: 'monthly_summary',
    headerTitle: 'MONTHLY OJT HOURS SUMMARY',
    is_system_default: true,
  },
] as const;

export function useReportTemplates() {
  const { user } = useAuth();

  return useQuery<FallbackReportTemplate[]>({
    queryKey: ['report-templates'],
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('report_templates')
        .select('*')
        .order('is_system_default', { ascending: false })
        .order('name', { ascending: true });

      if (error || !data || data.length === 0) {
        return [...SYSTEM_FALLBACK_TEMPLATES];
      }

      return data.map((row) => {
        const cfg = (row.config ?? {}) as Record<string, unknown>;
        return {
          id: row.id,
          name: row.name,
          report_type: row.report_type as ReportType,
          headerTitle:
            typeof cfg.headerTitle === 'string' && cfg.headerTitle.trim().length > 0
              ? cfg.headerTitle
              : row.name.toUpperCase(),
          is_system_default: row.is_system_default,
        };
      });
    },
  });
}
