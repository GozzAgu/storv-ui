/**
 * Operations tools a store can switch on/off in Settings → Operations tools.
 * Stored at `storeDetails.settings.operations`; each defaults on when unset. The
 * nav filter hides a switched-off tool, and the route guard redirects it, so a
 * tool that's off is gone from the menu and sealed at the URL.
 */

export type OperationsModule = 'cashUp' | 'stocktake' | 'debtors'

export interface OperationsToolSettings {
  cashUp?: boolean
  stocktake?: boolean
  debtors?: boolean
}

const MODULE_BY_SEGMENT: Record<string, OperationsModule> = {
  '/dashboard/cash-up': 'cashUp',
  '/dashboard/stocktake': 'stocktake',
  '/dashboard/debtors': 'debtors',
}

/** Which operations tool a dashboard path belongs to, or null. Demo prefix is ignored. */
export function getOperationsModuleForPath(path: string): OperationsModule | null {
  const normalized = path.replace(/^\/demo(?=\/)/, '')
  for (const [segment, module] of Object.entries(MODULE_BY_SEGMENT)) {
    if (normalized === segment || normalized.startsWith(`${segment}/`)) return module
  }
  return null
}

/** A tool is on unless the store explicitly set it to false. */
export function isOperationsModuleEnabled(
  module: OperationsModule,
  settings?: OperationsToolSettings | null
): boolean {
  return settings?.[module] !== false
}
