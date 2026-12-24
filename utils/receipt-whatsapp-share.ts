import {
  buildWhatsAppUrl,
  formatReceiptDateForWhatsApp,
  normalizeWhatsAppPhone,
} from '~/utils/whatsapp'
import { isWalkInCustomer } from '~/utils/sale-display'
import type { Receipt, ReceiptItem } from '~/stores/receipts'

export interface ReceiptShareInput {
  storeName?: string
  /** Currency-aware formatter from usePreferences so the message matches the app. */
  formatCurrency: (amount: number) => string
  /** Sale total after commission, computed by the caller (receiptSaleTotal). */
  total: number
}

export type ReceiptShareResult = 'system' | 'whatsapp' | 'clipboard' | 'cancelled'

function itemLine(item: ReceiptItem, money: (n: number) => string): string {
  const qty = Number(item.quantity) || 0
  const price = Number(item.price) || 0
  const name = item.itemName?.trim() || 'Item'
  return qty > 1 ? `${name} ×${qty} — ${money(price * qty)}` : `${name} — ${money(price)}`
}

/**
 * WhatsApp-ready receipt text (`*bold*`). Names the store, lists the items and the
 * total, and dates the sale so it still reads right once forwarded.
 */
export function buildReceiptShareMessage(receipt: Receipt, input: ReceiptShareInput): string {
  const money = input.formatCurrency
  const named = !isWalkInCustomer(receipt.customerName) && receipt.customerName?.trim()
  const greeting = named ? `Hi ${receipt.customerName.trim()},\n\n` : ''
  const store = input.storeName?.trim() || 'our shop'

  const lines: string[] = [`${greeting}Here's your receipt from *${store}*:`, '']
  lines.push(`*Sale ${receipt.receiptNumber || ''}*`.trim())

  for (const item of receipt.items ?? []) lines.push(itemLine(item, money))

  lines.push('', `*Total: ${money(input.total)}*`)
  if (receipt.paymentMethod) lines.push(`Paid by ${receipt.paymentMethod}`)
  if (receipt.date) lines.push(formatReceiptDateForWhatsApp(receipt.date))

  lines.push('', 'Thank you for your purchase! 🙏', 'Sent from Storvv')
  return lines.join('\n')
}

function canUseWebShare(): boolean {
  return (
    import.meta.client && typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  )
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (!import.meta.client) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Share a receipt: OS share sheet when available (iOS/Android), otherwise WhatsApp —
 * straight to the customer's number when we have one, else the WhatsApp contact
 * picker — and finally the clipboard. The shop owner sends it; nothing is sent
 * automatically.
 */
export async function shareReceiptOnWhatsApp(
  receipt: Receipt,
  input: ReceiptShareInput
): Promise<ReceiptShareResult> {
  const message = buildReceiptShareMessage(receipt, input)
  const title = `Receipt ${receipt.receiptNumber || ''}`.trim()

  if (canUseWebShare()) {
    try {
      await navigator.share({ title, text: message })
      return 'system'
    } catch (error: unknown) {
      if ((error as { name?: string })?.name === 'AbortError') return 'cancelled'
    }
  }

  if (import.meta.client) {
    const phone = normalizeWhatsAppPhone(receipt.customerPhone || '')
    const url = phone
      ? buildWhatsAppUrl(receipt.customerPhone || phone, message)
      : `https://wa.me/?text=${encodeURIComponent(message)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    return 'whatsapp'
  }

  if (await copyToClipboard(message)) return 'clipboard'
  return 'cancelled'
}
