import { isDemoModeActive } from '~/utils/demo-mode'

function dashboardBasePath(): string {
  if (import.meta.client && isDemoModeActive()) return '/demo/dashboard'
  return '/dashboard'
}

/**
 * A branch's team list (canonical). The URL uses branch/team wording; the Firestore data model
 * still uses stores/departments, so `storeId` here is the branch id.
 */
export function storeDepartmentsPath(storeId: string): string {
  return `${dashboardBasePath()}/branches/${storeId}/team`
}

/** A team's staff / settings page. */
export function departmentDetailPath(branchId: string, departmentId: string): string {
  return `${dashboardBasePath()}/branches/${branchId}/team/${departmentId}`
}

/**
 * True when viewing a team list or a team staff page. Matches the canonical
 * `/branches/{id}/team` routes and the legacy `/stores/{id}/departments` and `/departments`
 * paths, whose redirect shims render briefly before forwarding.
 */
export function isDepartmentsAreaPath(path: string): boolean {
  const normalized = path.replace(/^\/demo(?=\/)/, '')
  if (/^\/dashboard\/branches\/[^/]+\/team(?:\/|$)/.test(normalized)) return true
  if (normalized.startsWith('/dashboard/departments')) return true
  return /^\/dashboard\/stores\/[^/]+\/departments(?:\/|$)/.test(normalized)
}

/** True when a nav href targets the team area (canonical `/team` or legacy `/departments`). */
export function isDepartmentsNavHref(href: string): boolean {
  return href.includes('/team') || href.includes('/departments')
}

/** Resolve the team-list URL for a branch, with optional fallbacks. */
export function resolveStoreDepartmentsPath(
  storeId?: string | null,
  ...fallbacks: Array<string | null | undefined>
): string | null {
  const id = storeId || fallbacks.find((v) => v) || null
  return id ? storeDepartmentsPath(id) : null
}
