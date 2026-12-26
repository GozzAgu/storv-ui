import type { DashboardNavIconKey } from '~/utils/dashboard-nav-icons'
import type { BusinessCapability } from '~/types/business-experience'
import type { PermissionModule } from '~/types/staff-permissions'
import type { SubscriptionFeature } from '~/types/subscription'

export type DashboardNavDefinition = {
  name: string
  segment: string
  iconKey: DashboardNavIconKey
  requiresSuperAdmin?: boolean
  requiresManagerOrSuperAdmin?: boolean
  /** Staff need `view` on this module (super admins always pass). */
  permissionModule?: PermissionModule
  subscriptionFeature?: SubscriptionFeature
  /** Solo experience hides admin-complexity routes (subscription + role gates still apply). */
  businessCapability?: BusinessCapability
  /** Payments V2 confirmers only (owner or payments.confirm, as reported by the server). */
  requiresPaymentsConfirm?: boolean
  /** Trade partners feature switch (NUXT_PUBLIC_TRADE). */
  requiresTrade?: boolean
}

/** Canonical sidebar / native bottom-nav routes (web + iOS/Android Capacitor). */
export const DASHBOARD_NAV_DEFINITIONS: DashboardNavDefinition[] = [
  {
    name: 'Dashboard',
    segment: '',
    iconKey: 'dashboard',
    subscriptionFeature: 'dashboard',
  },
  {
    name: 'Inventory',
    segment: '/inventory',
    iconKey: 'inventory',
    subscriptionFeature: 'inventory',
  },
  {
    name: 'Sales',
    segment: '/receipts',
    iconKey: 'receipts',
    permissionModule: 'receipts',
    subscriptionFeature: 'receipts',
  },
  {
    name: 'Cash-up',
    segment: '/cash-up',
    iconKey: 'cash-up',
    permissionModule: 'receipts',
    subscriptionFeature: 'operations_tools',
    businessCapability: 'staffManagement',
  },
  {
    name: 'Stocktake',
    segment: '/stocktake',
    iconKey: 'stocktake',
    permissionModule: 'products',
    subscriptionFeature: 'operations_tools',
  },
  {
    name: 'Debtors',
    segment: '/debtors',
    iconKey: 'debtors',
    permissionModule: 'receipts',
    subscriptionFeature: 'operations_tools',
  },
  {
    name: 'Storefront',
    segment: '/storefront',
    iconKey: 'storefront',
    subscriptionFeature: 'inventory',
  },
  {
    name: 'Sales leads',
    segment: '/leads',
    iconKey: 'sales-leads',
    permissionModule: 'leads',
    subscriptionFeature: 'sales_leads',
  },
  {
    name: 'Customer buybacks',
    segment: '/buybacks',
    iconKey: 'buybacks',
    permissionModule: 'buybacks',
    subscriptionFeature: 'inventory',
  },
  {
    name: 'Supplier returns',
    segment: '/supplier-returns',
    iconKey: 'supplier-returns',
    permissionModule: 'products',
    subscriptionFeature: 'inventory',
  },
  {
    name: 'Stock loans',
    segment: '/seller-loans',
    iconKey: 'loans',
    permissionModule: 'sellerLoans',
    subscriptionFeature: 'seller_loans',
  },
  {
    name: 'Multi-Store Sync',
    segment: '/multi-store-sync',
    iconKey: 'sync',
    permissionModule: 'multiStoreSync',
    subscriptionFeature: 'multi_store_sync',
    businessCapability: 'multiLocationAdmin',
  },
  {
    name: 'Payment links',
    segment: '/payment-links',
    iconKey: 'payment-links',
    subscriptionFeature: 'payment_links',
    businessCapability: 'paymentLinks',
  },
  {
    name: 'Partners',
    segment: '/partners',
    iconKey: 'partners',
    requiresTrade: true,
  },
  {
    name: 'Awaiting payments',
    segment: '/payments/awaiting',
    iconKey: 'payments-awaiting',
    requiresPaymentsConfirm: true,
  },
  {
    name: 'Departments',
    segment: '/departments',
    iconKey: 'departments',
    requiresSuperAdmin: true,
    subscriptionFeature: 'departments',
    businessCapability: 'staffManagement',
  },
  {
    // Everyone sees it: the owner writes the rules, staff read and confirm them.
    name: 'Shop rules',
    segment: '/shop-rules',
    iconKey: 'shop-rules',
    businessCapability: 'staffManagement',
  },
  {
    name: 'Analytics',
    segment: '/analytics',
    iconKey: 'analytics',
    subscriptionFeature: 'analytics',
    permissionModule: 'financials',
  },
  {
    name: 'Profit & loss',
    segment: '/profit-loss',
    iconKey: 'profit-loss',
    subscriptionFeature: 'analytics',
    permissionModule: 'financials',
  },
  {
    name: 'Activity Logs',
    segment: '/activity',
    iconKey: 'activity',
    subscriptionFeature: 'activity_logs',
    requiresManagerOrSuperAdmin: true,
    // Who did what: nothing to tell apart when one person runs the shop.
    businessCapability: 'staffManagement',
  },
  { name: 'Help center', segment: '/help', iconKey: 'help' },
  {
    name: 'Settings',
    segment: '/settings',
    iconKey: 'settings',
    subscriptionFeature: 'settings',
  },
  {
    name: 'Profile',
    segment: '/profile',
    iconKey: 'profile',
    subscriptionFeature: 'profile',
  },
]

const NATIVE_MORE_PRIORITY = [
  'Storefront',
  'Sales leads',
  'Customer buybacks',
  'Supplier returns',
  'Stock loans',
  'Departments',
  'Shop rules',
  'Multi-Store Sync',
  'Payment links',
  'Partners',
  'Awaiting payments',
  'Activity Logs',
  'Help center',
  'Settings',
  'Profile',
] as const

export function filterDashboardNavItems(
  items: DashboardNavDefinition[],
  options: {
    isSuperAdmin: boolean
    isManager: boolean
    /** Branch admin of the current store (owners pass via `isSuperAdmin`). */
    isAdmin?: boolean
    canUseFeature: (feature: SubscriptionFeature) => boolean
    canViewModule?: (module: PermissionModule) => boolean
    canUseBusinessCapability?: (capability: BusinessCapability) => boolean
    hidePaymentLinks?: boolean
    hideStorefront?: boolean
    /** Per-store operations tools; each defaults on when undefined (Settings → Operations tools). */
    cashUpEnabled?: boolean
    stocktakeEnabled?: boolean
    debtorsEnabled?: boolean
    canConfirmPayments?: boolean
    tradeEnabled?: boolean
  }
): DashboardNavDefinition[] {
  const canSeeManagerOnlyFeatures = options.isSuperAdmin || options.isManager

  return items.filter((item) => {
    if (item.segment === '/payment-links' && options.hidePaymentLinks) return false
    if (item.segment === '/storefront' && options.hideStorefront) return false
    // Operations tools a store can switch off (Settings → Operations tools).
    const moduleToggles: Record<string, boolean | undefined> = {
      '/cash-up': options.cashUpEnabled,
      '/stocktake': options.stocktakeEnabled,
      '/debtors': options.debtorsEnabled,
    }
    if (moduleToggles[item.segment] === false) return false
    if (item.requiresPaymentsConfirm && !options.canConfirmPayments) return false
    if (item.requiresTrade && !options.tradeEnabled) return false
    if (item.requiresSuperAdmin && !options.isSuperAdmin) return false
    if (item.requiresManagerOrSuperAdmin && !canSeeManagerOnlyFeatures) return false
    if (item.permissionModule) {
      const canView =
        options.isSuperAdmin || options.canViewModule?.(item.permissionModule) === true
      if (!canView) return false
    }
    if (item.subscriptionFeature && !options.canUseFeature(item.subscriptionFeature)) return false
    if (
      item.businessCapability &&
      options.canUseBusinessCapability &&
      !options.canUseBusinessCapability(item.businessCapability)
    ) {
      return false
    }
    return true
  })
}

/** Surface stock ops first in the iOS/Android “More” sheet. */
export function orderNativeMoreNavItems<T extends { name: string }>(items: T[]): T[] {
  const priority = new Map<string, number>(NATIVE_MORE_PRIORITY.map((name, index) => [name, index]))
  return [...items].sort((a, b) => {
    const ai = priority.get(a.name) ?? 999
    const bi = priority.get(b.name) ?? 999
    return ai - bi || a.name.localeCompare(b.name)
  })
}
