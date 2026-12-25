export interface JournalConflictSnapshot {
  tasksPerformed: string;
  projectsHandled: string[];
  skillsLearned: string[];
  technologiesUsed: string[];
  problemsEncountered: string | null;
  solutionsTaken: string | null;
  dailyReflections: string | null;
  visibility: 'private' | 'shareable';
}

export function isPlacementInOrgMode(
  placement: { organization_id: string | null; org_detached_at?: string | null } | null | undefined,
): boolean {
  return Boolean(placement?.organization_id && !placement?.org_detached_at);
}

export function isValidAccountDeleteConfirmation(input: string): boolean {
  return input.trim() === 'DELETE';
}

export function canLeaveOrganization(params: {
  callerRole: 'org_admin' | 'supervisor' | 'intern';
  activeAdminCount: number;
}): { allowed: boolean; reason?: string } {
  if (params.callerRole === 'org_admin' && params.activeAdminCount <= 1) {
    return {
      allowed: false,
      reason: 'Assign another Organization Admin before leaving this organization.',
    };
  }
  return { allowed: true };
}

function mergeUniqueStrings(a: string[], b: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...a, ...b]) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function mergeText(serverText: string | null, localText: string | null): string | null {
  const s = (serverText ?? '').trim();
  const l = (localText ?? '').trim();
  if (!s && !l) return null;
  if (!s) return l;
  if (!l) return s;
  if (s === l) return s;
  if (s.includes(l)) return s;
  if (l.includes(s)) return l;
  return `${s}\n\n--- Offline draft ---\n${l}`;
}

/**
 * Pure conflict merger for offline journal version collisions.
 * Preserves both server and offline text without silent data loss,
 * deduplicates tag arrays, and defaults to 'private' if either version is private.
 */
export function mergeJournalConflict(
  local: JournalConflictSnapshot,
  server: JournalConflictSnapshot,
): JournalConflictSnapshot {
  return {
    tasksPerformed: mergeText(server.tasksPerformed, local.tasksPerformed) ?? '',
    projectsHandled: mergeUniqueStrings(server.projectsHandled, local.projectsHandled),
    skillsLearned: mergeUniqueStrings(server.skillsLearned, local.skillsLearned),
    technologiesUsed: mergeUniqueStrings(server.technologiesUsed, local.technologiesUsed),
    problemsEncountered: mergeText(server.problemsEncountered, local.problemsEncountered),
    solutionsTaken: mergeText(server.solutionsTaken, local.solutionsTaken),
    dailyReflections: mergeText(server.dailyReflections, local.dailyReflections),
    visibility:
      local.visibility === 'private' || server.visibility === 'private' ? 'private' : 'shareable',
  };
}
