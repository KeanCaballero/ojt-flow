export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          auth_user_id: string | null;
          full_name: string;
          email: string;
          avatar_url: string | null;
          timezone: string;
          theme_preference: 'light' | 'dark' | 'system';
          school_name: string | null;
          course_program: string | null;
          student_id_number: string | null;
          notification_prefs: Json;
          privacy_accepted_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          auth_user_id?: string | null;
          full_name: string;
          email: string;
          avatar_url?: string | null;
          timezone?: string;
          theme_preference?: 'light' | 'dark' | 'system';
          school_name?: string | null;
          course_program?: string | null;
          student_id_number?: string | null;
          notification_prefs?: Json;
          privacy_accepted_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          full_name?: string;
          email?: string;
          avatar_url?: string | null;
          timezone?: string;
          theme_preference?: 'light' | 'dark' | 'system';
          school_name?: string | null;
          course_program?: string | null;
          student_id_number?: string | null;
          notification_prefs?: Json;
          privacy_accepted_at?: string | null;
        };
        Relationships: [];
      };
      ojt_placements: {
        Row: {
          id: string;
          user_id: string;
          organization_id: string | null;
          linked_to_org_at: string | null;
          org_detached_at: string | null;
          title: string;
          company_name: string;
          company_address: string | null;
          department: string | null;
          supervisor_name: string | null;
          supervisor_email: string | null;
          supervisor_title: string | null;
          required_hours: number;
          start_date: string;
          expected_end_date: string | null;
          timezone: string;
          include_pre_org_in_approved: boolean;
          status: 'active' | 'completed' | 'archived';
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          organization_id?: string | null;
          title?: string;
          company_name: string;
          company_address?: string | null;
          department?: string | null;
          supervisor_name?: string | null;
          supervisor_email?: string | null;
          supervisor_title?: string | null;
          required_hours: number;
          start_date: string;
          expected_end_date?: string | null;
          timezone?: string;
          status?: 'active' | 'completed' | 'archived';
          is_primary?: boolean;
        };
        Update: {
          title?: string;
          company_name?: string;
          company_address?: string | null;
          department?: string | null;
          supervisor_name?: string | null;
          supervisor_email?: string | null;
          supervisor_title?: string | null;
          required_hours?: number;
          start_date?: string;
          expected_end_date?: string | null;
          timezone?: string;
          status?: 'active' | 'completed' | 'archived';
          is_primary?: boolean;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_peer_profiles: {
        Args: { p_org_id: string };
        Returns: Array<{
          id: string;
          full_name: string;
          avatar_url: string | null;
          email: string | null;
          school_name: string | null;
          course_program: string | null;
          student_id_number: string | null;
          peer_relationship: string;
        }>;
      };
      create_self_reminder_notification: {
        Args: {
          p_type: string;
          p_title: string;
          p_body?: string;
          p_action_url?: string | null;
          p_metadata?: Json;
        };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
