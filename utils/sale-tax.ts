import { roundMoney } from '~/utils/receipt-balance'

/**
 * Phase 0 VAT (Nigerian output VAT, default 7.5%).
 *
 * Two modes:
 *  - `inclusive` (default): the price the customer pays already contains VAT. The breakdown is
 *    *extracted* from the sale total, so the receipt `total` and every downstream money figure
 *    (balance-due, deposits, split payments) are untouched.
 *  - `exclusive`: VAT is added on top, so the amount the customer pays is `gross = net + vat`.
 *    Callers in this mode must add `vatAmount` to the receipt total before computing balances.
 *
 * All amounts are in naira (the unit receipts already use), not kobo.
 */

export const DEFAULT_VAT_RATE = 7.5

export type VatMode = 'inclusive' | 'exclusive'

/** Store-level VAT configuration, saved at `users/{owner}.storeDetails.settings.tax`. */
export interface StoreTaxConfig {
  vatEnabled: boolean
  /** Percentage, e.g. 7.5 for 7.5%. */
  vatRate: number
  vatMode: VatMode
  /** Tax Identification Number, shown on the invoice. */
  tin?: string
  /** Registered business name, when different from the display name. */
  businessRegName?: string
}

export interface VatBreakdown {
  vatRate: number
  vatMode: VatMode
  /** Taxable base (net of VAT). */
  vatNet: number
  vatAmount: number
  /** What the customer pays. In inclusive mode this equals the sale total passed in. */
  vatGross: number
}

/** Reasonable bounds so a typo can't produce a nonsense invoice. */
const MAX_VAT_RATE = 100

/**
 * Normalise whatever is stored on the owner doc into a usable config, applying defaults. Returns a
 * config with `vatEnabled: false` whenever VAT is off or the stored values are unusable, so callers
 * can treat "no VAT" and "misconfigured" the same way.
 */
export function resolveStoreTaxConfig(raw: unknown): StoreTaxConfig {
  const off: StoreTaxConfig = {
    vatEnabled: false,
    vatRate: DEFAULT_VAT_RATE,
    vatMode: 'inclusive',
  }
  if (!raw || typeof raw !== 'object') return off
  const r = raw as Record<string, unknown>
  if (r.vatEnabled !== true) return off

  const rate = typeof r.vatRate === 'number' && Number.isFinite(r.vatRate) ? r.vatRate : NaN
  if (!(rate > 0) || rate > MAX_VAT_RATE) return off

  const mode: VatMode = r.vatMode === 'exclusive' ? 'exclusive' : 'inclusive'
  const tin = typeof r.tin === 'string' && r.tin.trim() ? r.tin.trim() : undefined
  const businessRegName =
    typeof r.businessRegName === 'string' && r.businessRegName.trim()
      ? r.businessRegName.trim()
      : undefined

  return { vatEnabled: true, vatRate: rate, vatMode: mode, tin, businessRegName }
}

/**
 * Derive the VAT breakdown for a sale. `saleTotal` must be the amount the customer actually pays
 * for the goods (net of any trade-in credit, excluding commission) — i.e. `receiptSaleTotal()`.
 * Returns `null` when VAT does not apply, so callers can spread it conditionally.
 */
export function computeVat(saleTotal: number, cfg: StoreTaxConfig): VatBreakdown | null {
  if (!cfg.vatEnabled || !(cfg.vatRate > 0)) return null
  const base = roundMoney(saleTotal)
  if (!(base > 0)) return null

  const r = cfg.vatRate / 100
  if (cfg.vatMode === 'inclusive') {
    const vat = roundMoney((base * r) / (1 + r))
    return {
      vatRate: cfg.vatRate,
      vatMode: 'inclusive',
      vatNet: roundMoney(base - vat),
      vatAmount: vat,
      vatGross: base,
    }
  }

  const vat = roundMoney(base * r)
  return {
    vatRate: cfg.vatRate,
    vatMode: 'exclusive',
    vatNet: base,
    vatAmount: vat,
    vatGross: roundMoney(base + vat),
  }
}

/** The VAT fields persisted on a receipt, snapshotted at sale time. */
export interface ReceiptVatFields {
  vatRate: number
  vatMode: VatMode
  vatNet: number
  vatAmount: number
  tin?: string
}

/** Build the receipt patch from a breakdown, or `null` when VAT does not apply. */
export function receiptVatFields(
  breakdown: VatBreakdown | null,
  tin?: string
): ReceiptVatFields | null {
  if (!breakdown) return null
  return {
    vatRate: breakdown.vatRate,
    vatMode: breakdown.vatMode,
    vatNet: breakdown.vatNet,
    vatAmount: breakdown.vatAmount,
    ...(tin ? { tin } : {}),
  }
}
