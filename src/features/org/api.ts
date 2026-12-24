import type { AcceptInviteInput, CreateInviteInput, CreateOrgInput, OrgRole } from '@shared/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/app/auth-context';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

export type OrganizationRow = Database['public']['Tables']['organizations']['Row'];
export type OrgInvitationRow = Database['public']['Tables']['organization_invitations']['Row'];
export type SupervisorAssignmentRow = Database['public']['Tables']['supervisor_assignments']['Row'];

export interface MyOrganizationMembership {
  organization: OrganizationRow;
  role: OrgRole;
  status: string;
}

export interface PeerProfileRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  email: string | null;
  school_name: string | null;
  course_program: string | null;
  student_id_number: string | null;
  peer_relationship: string;
}

export function useMyOrganizations() {
  const { user } = useAuth();

  return useQuery<MyOrganizationMembership[]>({
    queryKey: ['my-organizations', user?.id],
    enabled: Boolean(user),
    staleTime: 30_000,
    queryFn: async () => {
      if (!user) return [];
      const supabase = getSupabaseClient();
      const { data: memberships, error: memErr } = await supabase
        .from('organization_members')
        .select('organization_id, role, status')
        .eq('user_id', user.id)
        .eq('status', 'active');

      if (memErr) throw memErr;
      if (!memberships || memberships.length === 0) return [];

      const orgIds = memberships.map((m) => m.organization_id);
      const { data: orgs, error: orgErr } = await supabase
        .from('organizations')
        .select('*')
        .in('id', orgIds);

      if (orgErr) throw orgErr;
      const orgMap = new Map((orgs ?? []).map((o) => [o.id, o]));

      return memberships
        .map((m) => {
          const org = orgMap.get(m.organization_id);
          if (!org) return null;
          return {
            organization: org,
            role: m.role as OrgRole,
            status: m.status,
          };
        })
        .filter((x): x is MyOrganizationMembership => x !== null);
    },
  });
}

export function useOrgPeers(orgId: string | null) {
  return useQuery<PeerProfileRow[]>({
    queryKey: ['org-peers', orgId],
    enabled: Boolean(orgId),
    staleTime: 20_000,
    queryFn: async () => {
      if (!orgId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_peer_profiles', { p_org_id: orgId });
      if (error) throw error;
      return (data ?? []) as PeerProfileRow[];
    },
  });
}

export function useOrgInvitations(orgId: string | null, isAdmin: boolean) {
  return useQuery<OrgInvitationRow[]>({
    queryKey: ['org-invitations', orgId],
    enabled: Boolean(orgId && isAdmin),
    staleTime: 15_000,
    queryFn: async () => {
      if (!orgId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('organization_invitations')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useOrgPlacementsAndAssignments(orgId: string | null, isAdmin: boolean) {
  return useQuery({
    queryKey: ['org-placements-assignments', orgId],
    enabled: Boolean(orgId && isAdmin),
    staleTime: 15_000,
    queryFn: async () => {
      if (!orgId) return { placements: [], assignments: [] };
      const supabase = getSupabaseClient();
      const [plRes, asRes] = await Promise.all([
        supabase
          .from('ojt_placements')
          .select('*')
          .eq('organization_id', orgId)
          .is('org_detached_at', null),
        supabase
          .from('supervisor_assignments')
          .select('*')
          .eq('organization_id', orgId)
          .eq('is_active', true),
      ]);
      if (plRes.error) throw plRes.error;
      if (asRes.error) throw asRes.error;
      return {
        placements: plRes.data ?? [],
        assignments: asRes.data ?? [],
      };
    },
  });
}

export function useCreateOrgMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateOrgInput) => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        organization?: OrganizationRow;
        error?: string;
      }>('org-manage', {
        body: {
          action: 'create_org',
          name: input.name,
          slug: input.slug,
          industry: input.industry ?? null,
          timezone: input.timezone,
          allow_supervisor_qr: input.allowSupervisorQr,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      if (!data?.organization) throw new Error('Failed to create organization.');
      return data.organization;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['my-organizations'] });
    },
  });
}

export function useCreateInviteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateInviteInput) => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        invitation?: OrgInvitationRow;
        raw_token?: string;
        error?: string;
      }>('org-manage', {
        body: {
          action: 'create_invite',
          organization_id: input.organizationId,
          email: input.email,
          invited_role: input.invitedRole,
          expires_in_days: input.expiresInDays,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      if (!data?.invitation || !data?.raw_token) throw new Error('Failed to create invite.');
      return { invitation: data.invitation, rawToken: data.raw_token };
    },
    onSuccess: async (_data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ['org-invitations', vars.organizationId] });
    },
  });
}

export function useRevokeInviteMutation(orgId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('organization_invitations')
        .update({ status: 'revoked' })
        .eq('id', inviteId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      if (orgId) {
        await queryClient.invalidateQueries({ queryKey: ['org-invitations', orgId] });
      }
    },
  });
}

export function useDetachMemberMutation(orgId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (targetUserId: string) => {
      if (!orgId) throw new Error('Organization required.');
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{ error?: string }>('org-manage', {
        body: {
          action: 'detach_member',
          organization_id: orgId,
          target_user_id: targetUserId,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: async () => {
      if (orgId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['org-peers', orgId] }),
          queryClient.invalidateQueries({ queryKey: ['org-placements-assignments', orgId] }),
          queryClient.invalidateQueries({ queryKey: ['placements'] }),
        ]);
      }
    },
  });
}

export function useAssignSupervisorMutation(orgId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      placementId: string;
      internUserId: string;
      supervisorUserId: string;
    }) => {
      if (!orgId || !user) throw new Error('Organization and admin session required.');
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('supervisor_assignments').insert({
        organization_id: orgId,
        placement_id: input.placementId,
        intern_user_id: input.internUserId,
        supervisor_user_id: input.supervisorUserId,
        assigned_by: user.id,
        is_active: true,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      if (orgId) {
        await queryClient.invalidateQueries({ queryKey: ['org-placements-assignments', orgId] });
      }
    },
  });
}

export interface InvitePreviewPayload {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  invited_role: OrgRole;
  invited_email: string;
  expires_at: string;
  email_matches: boolean;
}

export function usePreviewInvite(token: string | undefined) {
  const { user } = useAuth();

  return useQuery<InvitePreviewPayload>({
    queryKey: ['invite-preview', token, user?.id],
    enabled: Boolean(user && token && token.length >= 16),
    retry: false,
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        invitation?: InvitePreviewPayload;
        error?: string;
      }>('org-accept-invite', {
        body: { action: 'preview', token },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      if (!data?.invitation) throw new Error('Invitation could not be loaded.');
      return data.invitation;
    },
  });
}

export function useAcceptInviteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: AcceptInviteInput) => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        accepted?: boolean;
        error?: string;
      }>('org-accept-invite', {
        body: {
          action: 'accept',
          token: input.token,
          placement_mode: input.placementMode,
          existing_placement_id: input.existingPlacementId ?? null,
          title: input.title,
          required_hours: input.requiredHours,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['placements'] }),
      ]);
    },
  });
}

export function useLeaveOrgMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (organizationId: string) => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        left?: boolean;
        detached_placements?: number;
        error?: string;
      }>('org-manage', {
        body: {
          action: 'leave_organization',
          organization_id: organizationId,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return {
        left: Boolean(data?.left),
        detached_placements: data?.detached_placements ?? 0,
      };
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-organizations'] }),
        queryClient.invalidateQueries({ queryKey: ['placements'] }),
        queryClient.invalidateQueries({ queryKey: ['personal-data-counts'] }),
      ]);
    },
  });
}
