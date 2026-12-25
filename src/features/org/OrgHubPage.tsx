import { DEFAULT_TIMEZONE, slugifyOrgName, type OrgRole } from '@shared/domain';
import {
  Building2,
  Check,
  ClipboardCheck,
  Copy,
  Link as LinkIcon,
  Plus,
  QrCode,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import {
  useAssignSupervisorMutation,
  useCreateInviteMutation,
  useCreateOrgMutation,
  useDetachMemberMutation,
  useMyOrganizations,
  useOrgInvitations,
  useOrgPeers,
  useOrgPlacementsAndAssignments,
  useRevokeInviteMutation,
} from './api';
import { QrKioskPanel } from './QrKioskPanel';
import { SupervisorQueuePanel } from './SupervisorQueuePanel';

export function OrgHubPage() {
  const navigate = useNavigate();
  const { data: myOrgs = [], isLoading } = useMyOrganizations();
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [orgTab, setOrgTab] = useState<'overview' | 'queue' | 'kiosk'>('overview');

  const activeMembership =
    myOrgs.find((m) => m.organization.id === selectedOrgId) ?? myOrgs[0] ?? null;
  const activeOrg = activeMembership?.organization ?? null;
  const isAdmin = activeMembership?.role === 'org_admin';
  const canSupervise = isAdmin || activeMembership?.role === 'supervisor';

  const { data: peers = [] } = useOrgPeers(activeOrg?.id ?? null);
  const { data: invitations = [] } = useOrgInvitations(activeOrg?.id ?? null, isAdmin);
  const { data: plAndAssign } = useOrgPlacementsAndAssignments(activeOrg?.id ?? null, isAdmin);

  const createOrgMutation = useCreateOrgMutation();
  const createInviteMutation = useCreateInviteMutation();
  const revokeInviteMutation = useRevokeInviteMutation(activeOrg?.id ?? null);
  const detachMutation = useDetachMemberMutation(activeOrg?.id ?? null);
  const assignSupMutation = useAssignSupervisorMutation(activeOrg?.id ?? null);

  // Create Org form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [orgIndustry, setOrgIndustry] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);

  // Join via link/token box
  const [inviteInput, setInviteInput] = useState('');

  // Invite member form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('intern');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteErr, setInviteErr] = useState<string | null>(null);

  // Supervisor assignment state
  const [assignPlacementId, setAssignPlacementId] = useState('');
  const [assignSupervisorId, setAssignSupervisorId] = useState('');
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    try {
      const created = await createOrgMutation.mutateAsync({
        name: orgName.trim(),
        slug: (orgSlug.trim() || slugifyOrgName(orgName)).toLowerCase(),
        industry: orgIndustry.trim() || null,
        timezone: DEFAULT_TIMEZONE,
        allowSupervisorQr: true,
      });
      setSelectedOrgId(created.id);
      setOrgName('');
      setOrgSlug('');
      setSlugTouched(false);
      setOrgIndustry('');
      setShowCreateForm(false);
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Unable to create organization.');
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inviteInput.trim();
    if (!trimmed) return;
    const match = trimmed.match(/\/join\/([a-zA-Z0-9_-]+)/);
    const token = match ? match[1] : trimmed;
    navigate(`/join/${token}`);
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setInviteErr(null);
    setGeneratedLink(null);
    try {
      const { rawToken } = await createInviteMutation.mutateAsync({
        organizationId: activeOrg.id,
        email: inviteEmail.trim(),
        invitedRole: inviteRole,
        expiresInDays: 7,
      });
      const url = `${window.location.origin}/join/${rawToken}`;
      setGeneratedLink(url);
      setInviteEmail('');
    } catch (err) {
      setInviteErr(err instanceof Error ? err.message : 'Unable to create invite.');
    }
  };

  const handleCopyLink = async () => {
    if (!generatedLink) return;
    await navigator.clipboard.writeText(generatedLink);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAssignSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignMsg(null);
    const placement = plAndAssign?.placements.find((p) => p.id === assignPlacementId);
    if (!placement || !assignSupervisorId) return;
    try {
      await assignSupMutation.mutateAsync({
        placementId: placement.id,
        internUserId: placement.user_id,
        supervisorUserId: assignSupervisorId,
      });
      setAssignMsg('Supervisor assigned to intern placement.');
      setAssignPlacementId('');
      setAssignSupervisorId('');
    } catch (err) {
      setAssignMsg(err instanceof Error ? err.message : 'Failed to assign supervisor.');
    }
  };

  const supervisors = peers.filter(
    (p) => p.peer_relationship === 'supervisor' || p.peer_relationship === 'org_admin',
  );

  return (
    <div className="app-stagger space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Organization Hub</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            100% optional — most interns only need Personal Mode. Use this only if your host company
            gave you an invite link or uses a QR Kiosk.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
          {showCreateForm ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          {showCreateForm ? 'Close Form' : 'Create Organization'}
        </Button>
      </div>

      {/* Create Organization Form */}
      {showCreateForm && (
        <Card className="animate-panel-in">
          <CardContent className="p-5">
            <h2 className="text-sm font-semibold">Create a Host Organization</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              You will become the Organization Admin and can invite interns and supervisors.
            </p>
            <form onSubmit={(e) => void handleCreateOrg(e)} className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="org-name" className="block text-xs text-[var(--text-secondary)]">
                  Company / Organization name
                </label>
                <Input
                  id="org-name"
                  value={orgName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setOrgName(nextName);
                    if (!slugTouched) setOrgSlug(slugifyOrgName(nextName));
                  }}
                  placeholder="Metro General Hospital or Reyes & Co."
                  className="mt-1"
                  required
                />
              </div>
              <div>
                <label htmlFor="org-slug" className="block text-xs text-[var(--text-secondary)]">
                  URL slug
                </label>
                <Input
                  id="org-slug"
                  value={orgSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setOrgSlug(slugifyOrgName(e.target.value));
                  }}
                  placeholder="metro-general-hospital"
                  className="mt-1"
                  required
                />
              </div>
              <div>
                <label htmlFor="org-ind" className="block text-xs text-[var(--text-secondary)]">
                  Industry (optional)
                </label>
                <Input
                  id="org-ind"
                  value={orgIndustry}
                  onChange={(e) => setOrgIndustry(e.target.value)}
                  placeholder="e.g., Healthcare, Finance, Hospitality, IT"
                  className="mt-1"
                />
              </div>
              {createErr && (
                <p className="sm:col-span-3 rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]">
                  {createErr}
                </p>
              )}
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" disabled={createOrgMutation.isPending}>
                  {createOrgMutation.isPending ? 'Creating…' : 'Create Organization'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Join via Invite Link / Token */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <LinkIcon className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Have an Organization Invite?</h2>
          </div>
          <form onSubmit={handleJoinSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label="Invite link or token"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="Paste invite link (/join/...) or token code"
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">
              Open Invite
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active Organization Workspace */}
      {isLoading ? (
        <div className="skeleton-shimmer h-48 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      ) : !activeOrg ? (
        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-[var(--text-primary)]">
                      You are currently in Personal Mode
                    </p>
                    <span className="shrink-0 rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--status-self-fg)] sm:hidden">
                      Private by default
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Personal Mode works forever without a company account. Connect an organization
                    only when your host company uses OJT Flow for verification or QR kiosks.
                  </p>
                </div>
              </div>
              <span className="hidden shrink-0 rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-self-fg)] sm:inline-flex">
                Private by default
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  For Interns Joining a Host Company
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Paste your supervisor&apos;s invite link above to link an existing placement.
                  Pre-org self-logged hours stay intact and private journal entries remain hidden.
                </p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  For Supervisors &amp; OJT Coordinators
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Create a host organization workspace to invite interns, review correction
                  requests, and run a rotating HMAC QR check-in kiosk.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Org Switcher Pills if member of multiple orgs */}
          {myOrgs.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {myOrgs.map((m) => (
                <button
                  key={m.organization.id}
                  type="button"
                  onClick={() => setSelectedOrgId(m.organization.id)}
                  className={`pressable rounded-full px-3 py-1 text-xs font-medium ${
                    m.organization.id === activeOrg.id
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {m.organization.name} ({m.role.replace('_', ' ')})
                </button>
              ))}
            </div>
          )}

          {/* M8 Organization Sub-Navigation Tabs */}
          {canSupervise && (
            <div
              role="tablist"
              aria-label="Organization workspace section"
              className="grid w-full grid-cols-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:inline-flex sm:w-auto"
            >
              {(
                [
                  { id: 'overview', label: 'Overview', icon: Users },
                  { id: 'queue', label: 'Queue', icon: ClipboardCheck },
                  { id: 'kiosk', label: 'QR Kiosk', icon: QrCode },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = orgTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOrgTab(t.id)}
                    className={`pressable inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-[var(--shadow-primary-btn)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {orgTab === 'queue' && canSupervise ? (
            <div key="org-queue" className="animate-panel-in">
              <SupervisorQueuePanel organizationId={activeOrg.id} peers={peers} />
            </div>
          ) : orgTab === 'kiosk' && canSupervise ? (
            <div key="org-kiosk" className="animate-panel-in">
              <QrKioskPanel organizationId={activeOrg.id} />
            </div>
          ) : (
          <div key="org-overview" className="animate-panel-in space-y-4">
          {/* Admin Invite Panel */}
          {isAdmin && (
            <Card>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold">Invite Intern or Supervisor</h2>
                  </div>
                  <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--status-self-fg)]">
                    {activeOrg.name}
                  </span>
                </div>

                <form onSubmit={(e) => void handleSendInvite(e)} className="grid gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Input
                      aria-label="Invitee email"
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="intern@school.edu.ph"
                      required
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Invited role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                      className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
                    >
                      <option value="intern">Intern</option>
                      <option value="supervisor">Supervisor</option>
                      <option value="org_admin">Org Admin</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <Button type="submit" className="w-full" disabled={createInviteMutation.isPending}>
                      Generate Link
                    </Button>
                  </div>
                </form>

                {inviteErr && (
                  <p className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]">
                    {inviteErr}
                  </p>
                )}

                {generatedLink && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-approved-bg)] p-3 text-xs text-[var(--status-approved-fg)]">
                    <span className="truncate font-mono">{generatedLink}</span>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void handleCopyLink()}>
                      {copiedLink ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedLink ? 'Copied' : 'Copy Invite Link'}
                    </Button>
                  </div>
                )}

                {invitations.length > 0 && (
                  <ul className="divide-y divide-[var(--border-hairline)] text-xs">
                    {invitations.slice(0, 8).map((inv) => (
                      <li key={inv.id} className="flex items-center justify-between gap-2 py-2">
                        <div>
                          <span className="font-medium">{inv.email}</span>
                          <span className="ml-2 capitalize text-[var(--text-secondary)]">
                            {inv.invited_role.replace('_', ' ')} • {inv.status}
                          </span>
                        </div>
                        {inv.status === 'pending' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void revokeInviteMutation.mutateAsync(inv.id)}
                          >
                            Revoke
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          {/* Supervisor Assignment Panel (Admin) */}
          {isAdmin && (plAndAssign?.placements.length ?? 0) > 0 && (
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Assign Supervisor to Intern</h2>
                </div>
                <form
                  onSubmit={(e) => void handleAssignSupervisor(e)}
                  className="grid gap-2.5 sm:grid-cols-12"
                >
                  <select
                    aria-label="Select intern placement"
                    value={assignPlacementId}
                    onChange={(e) => setAssignPlacementId(e.target.value)}
                    className="h-11 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs sm:col-span-5"
                    required
                  >
                    <option value="">Select intern placement…</option>
                    {plAndAssign?.placements.map((p) => {
                      const peer = peers.find((m) => m.id === p.user_id);
                      return (
                        <option key={p.id} value={p.id}>
                          {peer?.full_name ?? p.user_id.slice(0, 8)} — {p.title}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Select supervisor"
                    value={assignSupervisorId}
                    onChange={(e) => setAssignSupervisorId(e.target.value)}
                    className="h-11 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs sm:col-span-4"
                    required
                  >
                    <option value="">Select supervisor…</option>
                    {supervisors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.peer_relationship.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                  <Button type="submit" className="sm:col-span-3" disabled={assignSupMutation.isPending}>
                    Assign
                  </Button>
                </form>
                {assignMsg && <p className="text-xs text-[var(--text-secondary)]">{assignMsg}</p>}
              </CardContent>
            </Card>
          )}

          {/* Active Members Roster */}
          <Card>
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Organization Members ({peers.length})</h2>
              </div>
              <ul className="divide-y divide-[var(--border-hairline)] text-xs">
                {peers.map((peer) => (
                  <li key={peer.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{peer.full_name}</p>
                      <p className="capitalize text-[var(--text-secondary)]">
                        {peer.peer_relationship.replace('_', ' ')}
                        {peer.email ? ` • ${peer.email}` : ''}
                      </p>
                    </div>
                    {isAdmin && peer.peer_relationship !== 'org_admin' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void detachMutation.mutateAsync(peer.id)}
                        disabled={detachMutation.isPending}
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        Detach
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          </div>
          )}
        </div>
      )}
    </div>
  );
}
