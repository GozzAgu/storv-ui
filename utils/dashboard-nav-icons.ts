import type { Component } from 'vue'
import {
  BadgeCheck,
  BookOpen,
  Building2,
  ChartNoAxesColumnIncreasing,
  CircleUserRound,
  ClipboardList,
  Coins,
  CreditCard,
  Ellipsis,
  Folder,
  FolderOpen,
  HandCoins,
  Handshake,
  History,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  LogOut,
  Network,
  Package,
  PackageX,
  ReceiptText,
  RefreshCcwDot,
  Settings2,
  Store,
  ShoppingBag,
  UserPlus,
  UsersRound,
  Wallet,
} from '~/icons'

export type DashboardNavIconKey =
  | 'dashboard'
  | 'inventory'
  | 'buybacks'
  | 'loans'
  | 'supplier-returns'
  | 'receipts'
  | 'cash-up'
  | 'stocktake'
  | 'debtors'
  | 'payment-links'
  | 'payments-awaiting'
  | 'partners'
  | 'storefront'
  | 'sales-leads'
  | 'customers'
  | 'departments'
  | 'shop-rules'
  | 'analytics'
  | 'profit-loss'
  | 'activity'
  | 'sync'
  | 'help'
  | 'settings'
  | 'profile'
  | 'more'
  | 'folder'
  | 'folder-open'
  | 'branch'
  | 'sign-out'

export const DASHBOARD_NAV_ICONS: Record<DashboardNavIconKey, Component> = {
  dashboard: LayoutDashboard,
  inventory: Package,
  // Paying a customer for a trade-in - a coin changing hands reads clearer than a bare arrow.
  buybacks: HandCoins,
  // Lending stock out to a seller is an agreement, not a cash wallet.
  loans: Handshake,
  // Defective stock going back to the supplier.
  'supplier-returns': PackageX,
  receipts: ReceiptText,
  'cash-up': Coins,
  stocktake: ClipboardList,
  debtors: CreditCard,
  'payment-links': Link2,
  'payments-awaiting': BadgeCheck,
  // Other businesses you trade with; `loans` already uses the handshake.
  partners: Network,
  storefront: ShoppingBag,
  // Distinct from `profile` below - a prospective customer, not the signed-in user.
  'sales-leads': UserPlus,
  customers: UsersRound,
  departments: Building2,
  'shop-rules': BookOpen,
  analytics: ChartNoAxesColumnIncreasing,
  'profit-loss': Wallet,
  // The conventional "history" glyph reads as an audit trail more instantly than a scroll.
  activity: History,
  sync: RefreshCcwDot,
  help: LifeBuoy,
  settings: Settings2,
  profile: CircleUserRound,
  // Matches the platform convention for a tab-bar "More" overflow entry.
  more: Ellipsis,
  folder: Folder,
  'folder-open': FolderOpen,
  branch: Store,
  'sign-out': LogOut,
}

/**
 * Each area's colour, from the marketing site's palette (blue, green, orange, purple, teal, rose
 * first). The side menu and phone bar draw the icon on a two-tone tile in this colour.
 */
export const DASHBOARD_NAV_COLORS: Record<DashboardNavIconKey, string> = {
  dashboard: '#3d63f2',
  inventory: '#16a34a',
  receipts: '#ea580c',
  'cash-up': '#15803d',
  stocktake: '#0369a1',
  debtors: '#be123c',
  customers: '#7c3aed',
  buybacks: '#0d9488',
  loans: '#e11d48',
  'supplier-returns': '#d97706',
  'payment-links': '#0284c7',
  'payments-awaiting': '#ca8a04',
  partners: '#db2777',
  storefront: '#0891b2',
  'sales-leads': '#c026d3',
  departments: '#4f46e5',
  'shop-rules': '#9333ea',
  analytics: '#059669',
  'profit-loss': '#0f766e',
  activity: '#64748b',
  sync: '#0ea5e9',
  help: '#e11d48',
  settings: '#475569',
  profile: '#3d63f2',
  more: '#64748b',
  folder: '#d97706',
  'folder-open': '#d97706',
  branch: '#7c3aed',
  'sign-out': '#64748b',
}
