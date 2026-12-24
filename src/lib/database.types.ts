export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      accomplishment_attachments: {
        Row: {
          accomplishment_id: string
          created_at: string
          file_name: string
          file_size_bytes: number
          id: string
          mime_type: string
          storage_bucket: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accomplishment_id: string
          created_at?: string
          file_name: string
          file_size_bytes: number
          id?: string
          mime_type: string
          storage_bucket?: string
          storage_path: string
          user_id: string
        }
        Update: {
          accomplishment_id?: string
          created_at?: string
          file_name?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string
          storage_bucket?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accomplishment_attachments_accomplishment_id_fkey"
            columns: ["accomplishment_id"]
            isOneToOne: false
            referencedRelation: "daily_accomplishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accomplishment_attachments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      accomplishment_comments: {
        Row: {
          accomplishment_id: string
          author_id: string
          body: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accomplishment_id: string
          author_id: string
          body: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          accomplishment_id?: string
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accomplishment_comments_accomplishment_id_fkey"
            columns: ["accomplishment_id"]
            isOneToOne: false
            referencedRelation: "daily_accomplishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accomplishment_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_adjustments: {
        Row: {
          actor_role: string
          adjusted_timestamp: string | null
          adjustment_type: string
          applied_by: string
          business_date: string
          correction_request_id: string | null
          created_at: string
          effective_event_type: string | null
          id: string
          minutes_delta: number | null
          placement_id: string
          reason: string
          target_event_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_role: string
          adjusted_timestamp?: string | null
          adjustment_type: string
          applied_by: string
          business_date: string
          correction_request_id?: string | null
          created_at?: string
          effective_event_type?: string | null
          id?: string
          minutes_delta?: number | null
          placement_id: string
          reason: string
          target_event_id?: string | null
          user_id: string
        }
        Update: {
          actor_role?: string
          adjusted_timestamp?: string | null
          adjustment_type?: string
          applied_by?: string
          business_date?: string
          correction_request_id?: string | null
          created_at?: string
          effective_event_type?: string | null
          id?: string
          minutes_delta?: number | null
          placement_id?: string
          reason?: string
          target_event_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_adjustments_applied_by_fkey"
            columns: ["applied_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_adjustments_correction_request_id_fkey"
            columns: ["correction_request_id"]
            isOneToOne: false
            referencedRelation: "correction_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_adjustments_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_adjustments_target_event_id_fkey"
            columns: ["target_event_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_adjustments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_events: {
        Row: {
          anomaly_flags: string[]
          capture_method: string
          captured_local_date: string
          client_event_id: string
          client_recorded_at: string
          created_at: string
          event_type: string
          id: string
          is_offline_captured: boolean
          notes: string | null
          organization_id: string | null
          placement_id: string
          qr_session_id: string | null
          server_received_at: string
          sync_drift_seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anomaly_flags?: string[]
          capture_method: string
          captured_local_date: string
          client_event_id: string
          client_recorded_at: string
          created_at?: string
          event_type: string
          id?: string
          is_offline_captured?: boolean
          notes?: string | null
          organization_id?: string | null
          placement_id: string
          qr_session_id?: string | null
          server_received_at?: string
          sync_drift_seconds?: number
          user_id: string
        }
        Update: {
          anomaly_flags?: string[]
          capture_method?: string
          captured_local_date?: string
          client_event_id?: string
          client_recorded_at?: string
          created_at?: string
          event_type?: string
          id?: string
          is_offline_captured?: boolean
          notes?: string | null
          organization_id?: string | null
          placement_id?: string
          qr_session_id?: string | null
          server_received_at?: string
          sync_drift_seconds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_events_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_events_qr_session_id_fkey"
            columns: ["qr_session_id"]
            isOneToOne: false
            referencedRelation: "qr_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_label: string
          actor_user_id: string | null
          after_state: Json | null
          before_state: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          organization_id: string | null
          placement_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_label: string
          actor_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          placement_id?: string | null
        }
        Update: {
          action?: string
          actor_label?: string
          actor_user_id?: string | null
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          placement_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
        ]
      }
      correction_requests: {
        Row: {
          business_date: string
          created_at: string
          id: string
          organization_id: string
          placement_id: string
          reason: string
          requested_payload: NonNullable<Json>
          requested_type: string
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          target_event_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          created_at?: string
          id?: string
          organization_id: string
          placement_id: string
          reason: string
          requested_payload: NonNullable<Json>
          requested_type: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_event_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          business_date?: string
          created_at?: string
          id?: string
          organization_id?: string
          placement_id?: string
          reason?: string
          requested_payload?: NonNullable<Json>
          requested_type?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_event_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "correction_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correction_requests_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correction_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correction_requests_target_event_id_fkey"
            columns: ["target_event_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correction_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_accomplishments: {
        Row: {
          client_entry_id: string
          created_at: string
          daily_reflections: string
          entry_date: string
          id: string
          placement_id: string
          problems_encountered: string
          projects_handled: string[]
          shared_at: string | null
          skills_learned: string[]
          solutions_taken: string
          tasks_performed: string
          technologies_used: string[]
          updated_at: string
          user_id: string
          version: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          client_entry_id: string
          created_at?: string
          daily_reflections?: string
          entry_date: string
          id?: string
          placement_id: string
          problems_encountered?: string
          projects_handled?: string[]
          shared_at?: string | null
          skills_learned?: string[]
          solutions_taken?: string
          tasks_performed?: string
          technologies_used?: string[]
          updated_at?: string
          user_id: string
          version?: number
          visibility?: string
        }
        Update: {
          client_entry_id?: string
          created_at?: string
          daily_reflections?: string
          entry_date?: string
          id?: string
          placement_id?: string
          problems_encountered?: string
          projects_handled?: string[]
          shared_at?: string | null
          skills_learned?: string[]
          solutions_taken?: string
          tasks_performed?: string
          technologies_used?: string[]
          updated_at?: string
          user_id?: string
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_accomplishments_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_accomplishments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          country_code: string
          created_at: string
          holiday_date: string
          holiday_type: string
          id: string
          name: string
          organization_id: string | null
          placement_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_code?: string
          created_at?: string
          holiday_date: string
          holiday_type: string
          id?: string
          name: string
          organization_id?: string | null
          placement_id?: string | null
        }
        Update: {
          country_code?: string
          created_at?: string
          holiday_date?: string
          holiday_type?: string
          id?: string
          name?: string
          organization_id?: string | null
          placement_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "holidays_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "holidays_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_url: string | null
          body: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          organization_id: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          body?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ojt_placements: {
        Row: {
          company_address: string | null
          company_name: string
          created_at: string
          department: string | null
          expected_end_date: string | null
          id: string
          include_pre_org_in_approved: boolean
          is_primary: boolean
          linked_to_org_at: string | null
          org_detached_at: string | null
          organization_id: string | null
          required_hours: number
          start_date: string
          status: string
          supervisor_email: string | null
          supervisor_name: string | null
          supervisor_title: string | null
          timezone: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_address?: string | null
          company_name: string
          created_at?: string
          department?: string | null
          expected_end_date?: string | null
          id?: string
          include_pre_org_in_approved?: boolean
          is_primary?: boolean
          linked_to_org_at?: string | null
          org_detached_at?: string | null
          organization_id?: string | null
          required_hours: number
          start_date: string
          status?: string
          supervisor_email?: string | null
          supervisor_name?: string | null
          supervisor_title?: string | null
          timezone?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_address?: string | null
          company_name?: string
          created_at?: string
          department?: string | null
          expected_end_date?: string | null
          id?: string
          include_pre_org_in_approved?: boolean
          is_primary?: boolean
          linked_to_org_at?: string | null
          org_detached_at?: string | null
          organization_id?: string | null
          required_hours?: number
          start_date?: string
          status?: string
          supervisor_email?: string | null
          supervisor_name?: string | null
          supervisor_title?: string | null
          timezone?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ojt_placements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ojt_placements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string | null
          expires_at: string
          id: string
          invited_by: string
          invited_role: string
          organization_id: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email?: string | null
          expires_at: string
          id?: string
          invited_by: string
          invited_role: string
          organization_id: string
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          invited_by?: string
          invited_role?: string
          organization_id?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          left_at: string | null
          organization_id: string
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          organization_id: string
          role: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          organization_id?: string
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          created_at: string
          created_by: string
          default_timezone: string
          id: string
          industry: string | null
          name: string
          settings: NonNullable<Json>
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by: string
          default_timezone?: string
          id?: string
          industry?: string | null
          name: string
          settings?: NonNullable<Json>
          slug: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string
          default_timezone?: string
          id?: string
          industry?: string | null
          name?: string
          settings?: NonNullable<Json>
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string | null
          avatar_url: string | null
          course_program: string | null
          created_at: string
          deleted_at: string | null
          email: string
          full_name: string
          id: string
          notification_prefs: NonNullable<Json>
          privacy_accepted_at: string | null
          school_name: string | null
          student_id_number: string | null
          theme_preference: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          avatar_url?: string | null
          course_program?: string | null
          created_at?: string
          deleted_at?: string | null
          email: string
          full_name: string
          id: string
          notification_prefs?: NonNullable<Json>
          privacy_accepted_at?: string | null
          school_name?: string | null
          student_id_number?: string | null
          theme_preference?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          avatar_url?: string | null
          course_program?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string
          full_name?: string
          id?: string
          notification_prefs?: NonNullable<Json>
          privacy_accepted_at?: string | null
          school_name?: string | null
          student_id_number?: string | null
          theme_preference?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          is_active: boolean
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_scan_attempts: {
        Row: {
          attendance_event_id: string | null
          created_at: string
          id: string
          ip_hash: string | null
          nonce_hash: string
          organization_id: string | null
          outcome: string
          placement_id: string | null
          qr_session_id: string | null
          resolved_action: string | null
          user_id: string
          window_slot: number | null
        }
        ComputedFields: never
        Insert: {
          attendance_event_id?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          nonce_hash: string
          organization_id?: string | null
          outcome: string
          placement_id?: string | null
          qr_session_id?: string | null
          resolved_action?: string | null
          user_id: string
          window_slot?: number | null
        }
        Update: {
          attendance_event_id?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          nonce_hash?: string
          organization_id?: string | null
          outcome?: string
          placement_id?: string | null
          qr_session_id?: string | null
          resolved_action?: string | null
          user_id?: string
          window_slot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "qr_scan_attempts_attendance_event_id_fkey"
            columns: ["attendance_event_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_scan_attempts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_scan_attempts_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_scan_attempts_qr_session_id_fkey"
            columns: ["qr_session_id"]
            isOneToOne: false
            referencedRelation: "qr_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_scan_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_sessions: {
        Row: {
          allowed_actions: string[]
          created_at: string
          created_by: string
          expires_at: string
          id: string
          is_active: boolean
          label: string
          mode: string
          organization_id: string
          revoked_at: string | null
          rotation_seconds: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_actions?: string[]
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          is_active?: boolean
          label: string
          mode?: string
          organization_id: string
          revoked_at?: string | null
          rotation_seconds?: number
          starts_at?: string
        }
        Update: {
          allowed_actions?: string[]
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          is_active?: boolean
          label?: string
          mode?: string
          organization_id?: string
          revoked_at?: string | null
          rotation_seconds?: number
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      report_templates: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          is_system_default: boolean
          name: string
          organization_id: string | null
          owner_user_id: string | null
          report_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_system_default?: boolean
          name: string
          organization_id?: string | null
          owner_user_id?: string | null
          report_type: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_system_default?: boolean
          name?: string
          organization_id?: string | null
          owner_user_id?: string | null
          report_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_templates_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supervisor_approvals: {
        Row: {
          comment: string | null
          created_at: string
          decision: string
          id: string
          intern_user_id: string
          organization_id: string
          period_end: string
          period_start: string
          placement_id: string
          scope_type: string
          snapshot_minutes: number
          supervisor_user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          decision: string
          id?: string
          intern_user_id: string
          organization_id: string
          period_end: string
          period_start: string
          placement_id: string
          scope_type: string
          snapshot_minutes: number
          supervisor_user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          decision?: string
          id?: string
          intern_user_id?: string
          organization_id?: string
          period_end?: string
          period_start?: string
          placement_id?: string
          scope_type?: string
          snapshot_minutes?: number
          supervisor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supervisor_approvals_intern_user_id_fkey"
            columns: ["intern_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_approvals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_approvals_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_approvals_supervisor_user_id_fkey"
            columns: ["supervisor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supervisor_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string
          id: string
          intern_user_id: string
          is_active: boolean
          is_primary: boolean
          organization_id: string
          placement_id: string
          supervisor_user_id: string
          unassigned_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by: string
          id?: string
          intern_user_id: string
          is_active?: boolean
          is_primary?: boolean
          organization_id: string
          placement_id: string
          supervisor_user_id: string
          unassigned_at?: string | null
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          id?: string
          intern_user_id?: string
          is_active?: boolean
          is_primary?: boolean
          organization_id?: string
          placement_id?: string
          supervisor_user_id?: string
          unassigned_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supervisor_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_assignments_intern_user_id_fkey"
            columns: ["intern_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_assignments_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisor_assignments_supervisor_user_id_fkey"
            columns: ["supervisor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_share_links: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          include_shared_journal: boolean
          label: string
          period_end: string
          period_start: string
          placement_id: string
          revoked_at: string | null
          token_hash: string
          user_id: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          include_shared_journal?: boolean
          label: string
          period_end: string
          period_start: string
          placement_id: string
          revoked_at?: string | null
          token_hash: string
          user_id: string
          view_count?: number
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          include_shared_journal?: boolean
          label?: string
          period_end?: string
          period_start?: string
          placement_id?: string
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "verification_share_links_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_share_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedules: {
        Row: {
          auto_break_threshold_minutes: number
          break_policy: string
          count_overtime: boolean
          created_at: string
          default_break_minutes: number
          effective_from: string
          effective_to: string | null
          id: string
          is_overnight: boolean
          late_grace_minutes: number
          max_creditable_minutes_per_day: number | null
          placement_id: string
          rounding_minutes: number
          scheduled_end_time: string
          scheduled_start_time: string
          updated_at: string
          work_days: number[]
        }
        ComputedFields: never
        Insert: {
          auto_break_threshold_minutes?: number
          break_policy?: string
          count_overtime?: boolean
          created_at?: string
          default_break_minutes?: number
          effective_from: string
          effective_to?: string | null
          id?: string
          is_overnight?: boolean
          late_grace_minutes?: number
          max_creditable_minutes_per_day?: number | null
          placement_id: string
          rounding_minutes?: number
          scheduled_end_time?: string
          scheduled_start_time?: string
          updated_at?: string
          work_days?: number[]
        }
        Update: {
          auto_break_threshold_minutes?: number
          break_policy?: string
          count_overtime?: boolean
          created_at?: string
          default_break_minutes?: number
          effective_from?: string
          effective_to?: string | null
          id?: string
          is_overnight?: boolean
          late_grace_minutes?: number
          max_creditable_minutes_per_day?: number | null
          placement_id?: string
          rounding_minutes?: number
          scheduled_end_time?: string
          scheduled_start_time?: string
          updated_at?: string
          work_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "work_schedules_placement_id_fkey"
            columns: ["placement_id"]
            isOneToOne: false
            referencedRelation: "ojt_placements"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_self_reminder_notification: {
        Args: {
          p_action_url?: string
          p_body?: string
          p_metadata?: Json
          p_title: string
          p_type: string
        }
        Returns: string
      }
      get_peer_profiles: {
        Args: { p_org_id: string }
        Returns: {
          avatar_url: string
          course_program: string
          email: string
          full_name: string
          id: string
          peer_relationship: string
          school_name: string
          student_id_number: string
        }[]
      }
      set_primary_placement: {
        Args: { p_placement_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
