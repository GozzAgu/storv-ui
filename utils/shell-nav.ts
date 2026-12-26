import type { InjectionKey, Ref } from 'vue'
import type { DashboardNavIconKey } from '~/utils/dashboard-nav-icons'
import { isDepartmentsAreaPath, isDepartmentsNavHref } from '~/utils/department-routes'

/**
 * Information architecture for the web shell (sidebar, bottom bar).
 * Routes and access rules still come from DASHBOARD_NAV_DEFINITIONS; this file only decides
 * labels and grouping. See docs/REDESIGN_AUDIT_AND_IA.md.
 */

export type ShellNavSourceItem = {
  name: string
  href: string
  iconKey: DashboardNavIconKey
  /** Things waiting for this person on that page; 0 or missing shows nothing. */
  badge?: number
}

export type ShellNavItem = ShellNavSourceItem & { label: string }

export type ShellNavSection = {
  id: string
  label: string | null
  items: ShellNavItem[]
}

/** The title the top bar shows, so page headers can skip repeating it. */
export const SHELL_PAGE_TITLE_KEY: InjectionKey<Readonly<Ref<string>>> = Symbol('shellPageTitle')

/** Compares page labels loosely: case, spacing and "&" vs "and" don't count as a difference. */
export function sameShellLabel(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const norm = (s: string | null | undefined) =>
    String(s ?? '')
      .toLowerCase()
      .replace(/&amp;|&/g, 'and')
      .replace(/\s+/g, ' ')
      .trim()
  const left = norm(a)
  return left !== '' && left === norm(b)
}

export const SHELL_CUSTOMERS_NAV_NAME = 'Customers'
export const SHELL_BRANCHES_NAV_NAME = 'Branches'

/** Labels say what each page is for, so people can tell routes apart at a glance. */
const SHELL_LABELS: Record<string, string> = {
  Dashboard: 'Overview',
  Analytics: 'Insights',
  'Profit & loss': 'Earnings',
  Storefront: 'Online store',
  'Sales leads': 'Enquiries',
  'Awaiting payments': 'Unpaid orders',
  Departments: 'Team',
  'Multi-Store Sync': 'Branch transfers',
  'Stock loans': 'Stock lent out',
  'Customer buybacks': 'Customer trade-ins',
  'Supplier returns': 'Returns & write-offs',
  Partners: 'Trade with shops',
  'Activity Logs': 'Activity log',
  'Help center': 'Help',
}

const SHELL_SECTIONS: ReadonlyArray<{
  id: string
  label: string | null
  items: readonly string[]
}> = [
  {
    id: 'primary',
    label: null,
    items: [
      'Dashboard',
      'Inventory',
      'Sales',
      SHELL_CUSTOMERS_NAV_NAME,
      'Analytics',
      'Profit & loss',
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      'Cash-up',
      'Stocktake',
      'Debtors',
      'Multi-Store Sync',
      'Stock loans',
      'Customer buybacks',
      'Supplier returns',
      'Sales leads',
      'Storefront',
      'Payment links',
      'Awaiting payments',
      'Partners',
    ],
  },
  {
    id: 'organization',
    label: 'Your business',
    items: ['Departments', 'Shop rules', SHELL_BRANCHES_NAV_NAME, 'Activity Logs'],
  },
]

const SHELL_FOOTER = ['Help center', 'Settings'] as const

/** Phone bottom bar destinations; everything else lives behind "More". */
export const SHELL_BOTTOM_NAV = [
  'Dashboard',
  'Inventory',
  'Sales',
  SHELL_CUSTOMERS_NAV_NAME,
] as const

const ROUTE_TITLES: Record<string, string> = {
  branches: 'Branches',
  customers: 'Customers',
  notifications: 'Notifications',
  payments: 'Payments',
  returns: 'Returns',
  'storefront-inquiries': 'Storefront inquiries',
  'experience-unavailable': 'Unavailable',
  stores: 'Team',
}

/** Title for dashboard routes that are not nav destinations. `subPath` is relative to the dashboard base. */
export function shellRouteTitle(subPath: string): string {
  const segment = subPath.replace(/^\/+/, '').split('/')[0] ?? ''
  return ROUTE_TITLES[segment] ?? ''
}

export function shellNavLabel(name: string): string {
  return SHELL_LABELS[name] ?? name
}

function withLabel(item: ShellNavSourceItem): ShellNavItem {
  return { ...item, label: shellNavLabel(item.name) }
}

function pick(items: ShellNavSourceItem[], names: readonly string[]): ShellNavItem[] {
  return names
    .map((name) => items.find((item) => item.name === name))
    .filter((item): item is ShellNavSourceItem => !!item)
    .map(withLabel)
}

export function buildShellNavSections(items: ShellNavSourceItem[]): ShellNavSection[] {
  return SHELL_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    items: pick(items, section.items),
  })).filter((section) => section.items.length > 0)
}

export function buildShellFooterNav(items: ShellNavSourceItem[]): ShellNavItem[] {
  return pick(items, SHELL_FOOTER)
}

export function buildShellBottomNav(items: ShellNavSourceItem[]): ShellNavItem[] {
  return pick(items, SHELL_BOTTOM_NAV)
}

/** Everything the phone bottom bar doesn't show, in sidebar order, for its expanded "More" grid. */
export function buildShellMoreNav(items: ShellNavSourceItem[]): ShellNavItem[] {
  const names = [...SHELL_SECTIONS.flatMap((section) => section.items), ...SHELL_FOOTER].filter(
    (name) => !(SHELL_BOTTOM_NAV as readonly string[]).includes(name)
  )
  return pick(items, names)
}

/** The "More" grid, grouped: primary leftovers with help and settings first, then sidebar sections. */
export function buildShellMoreSections(items: ShellNavSourceItem[]): ShellNavSection[] {
  const inBottomNav = (name: string) => (SHELL_BOTTOM_NAV as readonly string[]).includes(name)
  const [primary, ...rest] = SHELL_SECTIONS
  const general = {
    id: 'general',
    label: 'General',
    items: [...(primary?.items ?? []), ...SHELL_FOOTER],
  }
  return [general, ...rest]
    .map((section) => ({
      id: section.id,
      label: section.label,
      items: pick(
        items,
        section.items.filter((name) => !inBottomNav(name))
      ),
    }))
    .filter((section) => section.items.length > 0)
}

export function isDashboardNavActive(currentPath: string, href: string, visibleHrefs: string[]) {
  // On a team page only the Team nav item lights up (its href now lives under /branches/.../team,
  // so without this the Branches item would also match by prefix).
  if (isDepartmentsAreaPath(currentPath)) {
    return isDepartmentsNavHref(href)
  }

  const hasLongerMatch = visibleHrefs.some((otherHref) => {
    if (otherHref === href) return false
    if (otherHref.length <= href.length) return false
    return currentPath.startsWith(otherHref)
  })
  if (hasLongerMatch) return false
  if (currentPath === href) return true
  // The Overview link ("/dashboard", or "/demo/dashboard" in the demo) only matches itself,
  // otherwise every page no other link claims would light up Overview.
  const isOverviewHref = /^(?:\/demo)?\/dashboard\/?$/.test(href)
  if (!isOverviewHref && currentPath.startsWith(`${href}/`)) return true
  return false
}
