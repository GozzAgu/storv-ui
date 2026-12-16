export function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  confirmed: 'Confirmed',
  awaiting_confirmation: 'Awaiting confirmation',
  refunded: 'Refunded',
}

export function generateReceiptEmailHTML(
  receiptData: Record<string, unknown>,
  opts: { attached?: boolean } = {}
): string {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
    }).format(amount)
  }

  const formatDate = (date: unknown) => {
    if (!date) return ''
    const d =
      date &&
      typeof date === 'object' &&
      'toDate' in date &&
      typeof (date as { toDate?: () => Date }).toDate === 'function'
        ? (date as { toDate: () => Date }).toDate()
        : new Date(date as string)
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const items = Array.isArray(receiptData.items) ? receiptData.items : []
  const itemsHtml = items
    .map((item: Record<string, unknown>) => {
      const price = Number(item.price) || 0
      const qty = Number(item.quantity) || 1
      const itemTotal = price * qty
      return `
 <tr style="border-bottom: 1px solid #e5e7eb;">
 <td style="padding: 8px;">${escapeHtml(String(item.itemName || ''))}</td>
 <td style="padding: 8px; text-align: center;">${qty}</td>
 <td style="padding: 8px; text-align: right;">${formatCurrency(price)}</td>
 <td style="padding: 8px; text-align: right;">${formatCurrency(itemTotal)}</td>
 </tr>
 `
    })
    .join('')

  const payments =
    receiptData.v2 === true && Array.isArray(receiptData.payments)
      ? (receiptData.payments as Record<string, unknown>[])
      : []
  const balanceKobo =
    typeof receiptData.balanceDueKobo === 'number' ? receiptData.balanceDueKobo : null
  const paymentsHtml =
    receiptData.v2 === true
      ? `
 <h2 style="font-size: 16px; margin: 24px 0 8px;">Payments</h2>
 <table style="width: 100%; border-collapse: collapse;">
 <tbody>${
   payments.length
     ? payments
         .map((p) => {
           const refunded = Number(p.refundedKobo) || 0
           const label = PAYMENT_STATUS_LABEL[String(p.status)] || ''
           return `
 <tr style="border-bottom: 1px solid #e5e7eb;">
 <td style="padding: 6px 8px;">${escapeHtml(String(p.methodLabel || 'Payment'))}</td>
 <td style="padding: 6px 8px;">${escapeHtml(label)}${
             refunded > 0 && p.status !== 'refunded'
               ? ` (${formatCurrency(refunded / 100)} refunded)`
               : ''
           }</td>
 <td style="padding: 6px 8px; text-align: right;">${formatCurrency(
   (Number(p.amountKobo) || 0) / 100
 )}</td>
 </tr>`
         })
         .join('')
     : '<tr><td style="padding: 6px 8px;">No payments yet.</td></tr>'
 }</tbody>
 </table>
 ${
   balanceKobo !== null
     ? `<p style="font-size: 14px; font-weight: bold; text-align: right;">${
         balanceKobo > 0 ? `Balance due: ${formatCurrency(balanceKobo / 100)}` : 'Paid in full'
       }</p>`
     : ''
 }`
      : ''

  return `
 <!DOCTYPE html>
 <html>
 <head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width, initial-scale=1.0">
 <title>Receipt ${escapeHtml(String(receiptData.receiptNumber || ''))}</title>
 </head>
 <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
 <div style="text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px;">
 <h1 style="margin: 0; font-size: 24px; font-weight: bold;">${escapeHtml(
   String(receiptData.storeName || receiptData.businessName || 'Store')
 )}</h1>
 ${
   receiptData.storeBranchName
     ? `<p style="margin: 4px 0 0; font-size: 14px; color: #666;">${escapeHtml(
         String(receiptData.storeBranchName)
       )}</p>`
     : ''
 }
 </div>
 <p style="font-size: 14px;">Hi ${escapeHtml(String(receiptData.customerName || 'Customer'))},</p>
 <p style="font-size: 14px;">${
   opts.attached ? 'Please find your receipt attached.' : 'Here is your receipt.'
 }</p>
 <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
 <thead>
 <tr style="border-bottom: 2px solid #333;">
 <th style="padding: 10px; text-align: left;">Item</th>
 <th style="padding: 10px; text-align: center;">Qty</th>
 <th style="padding: 10px; text-align: right;">Price</th>
 <th style="padding: 10px; text-align: right;">Total</th>
 </tr>
 </thead>
 <tbody>${itemsHtml}</tbody>
 </table>
 ${
   Number(receiptData.vatAmount) > 0
     ? `<p style="font-size: 13px; color: #555; text-align: right; margin: 0 0 4px;">VAT (${
         Number(receiptData.vatRate) || 0
       }%)${receiptData.vatMode === 'inclusive' ? ' incl.' : ''}: ${formatCurrency(
         Number(receiptData.vatAmount) || 0
       )}</p>`
     : ''
 }
 <p style="font-size: 18px; font-weight: bold; text-align: right;">Total: ${formatCurrency(
   Number(receiptData.total) || 0
 )}</p>${paymentsHtml}
 <p style="font-size: 12px; color: #666;">Receipt #${escapeHtml(
   String(receiptData.receiptNumber || '')
 )} · ${formatDate(receiptData.date)}</p>
 <p style="margin-top: 24px; font-size: 12px; color: #666;">Thank you for your business.</p>
 <p style="font-size: 11px; color: #999;">Receipt by <a href="https://storvv.com/?utm_source=receipt&amp;utm_medium=email" style="color: #666; font-weight: 600;">Storvv</a>. Run your shop's stock and sales from your phone.</p>
 </body>
 </html>
 `
}
