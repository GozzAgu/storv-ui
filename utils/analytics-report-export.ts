import { csvRow } from '~/utils/csv'

export type AnalyticsExportProduct = {
  name: string
  quantity: number
  revenue: number
}

export type AnalyticsExportCustomer = {
  name: string
  email: string
  orders: number
  totalSpent: number
}

export type AnalyticsExportReturn = {
  receiptNumber: string
  date: Date
  amount: number
  reason?: string
}

export type AnalyticsReportSnapshot = {
  periodLabel: string
  selectedPeriod: string
  formatCurrency: (value: number) => string
  formatReturnDate: (date: Date) => string
  totalRevenue: number
  totalSales: number
  totalOrders: number
  averageOrderValue: number
  lowStockCount: number
  repeatPurchaseRate: number
  refundedCount: number
  refundAmount: number
  refundRate: number
  topProducts: AnalyticsExportProduct[]
  topCustomers: AnalyticsExportCustomer[]
  recentReturns: AnalyticsExportReturn[]
  /** Percent against the previous period; 0 or missing when there's nothing to compare. */
  revenueChange?: number
  /** e.g. "previous 12 months". */
  previousPeriodLabel?: string
  revenueTrend?: Array<{ label: string; value: number }>
  /** Short money for the chart axis, e.g. ₦20M. */
  formatAxis?: (value: number) => string
  paymentMethods?: Array<{ label: string; count: number; revenue: number }>
  /** Optional company branding on the PDF cover header. */
  businessName?: string
  companyLogoUrl?: string
}

async function loadImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(new Error('read failed'))
      reader.readAsDataURL(blob)
    })
    return dataUrl.startsWith('data:image') ? dataUrl : null
  } catch {
    return null
  }
}

export function downloadAnalyticsCsv(snapshot: AnalyticsReportSnapshot) {
  let csvContent = 'Analytics & Sales Report\n'
  csvContent += `Period: ${snapshot.periodLabel}\n`
  csvContent += `Generated: ${new Date().toLocaleDateString()}\n\n`

  csvContent += 'Key Metrics\n'
  csvContent += 'Metric,Value\n'
  csvContent += `Total Revenue,${snapshot.totalRevenue}\n`
  csvContent += `Total Sales,${snapshot.totalSales}\n`
  csvContent += `Total Orders,${snapshot.totalOrders}\n`
  csvContent += `Average Order Value,${snapshot.averageOrderValue}\n`
  csvContent += `Low Stock Items,${snapshot.lowStockCount}\n`
  csvContent += `Repeat Purchase Rate,${snapshot.repeatPurchaseRate.toFixed(1)}%\n\n`

  csvContent += 'Top Products\n'
  csvContent += 'Product,Quantity,Revenue\n'
  snapshot.topProducts.slice(0, 10).forEach((product) => {
    csvContent += csvRow([product.name, product.quantity, product.revenue])
  })
  csvContent += '\n'

  csvContent += 'Top Customers\n'
  csvContent += 'Customer Name,Email,Orders,Total Spent\n'
  snapshot.topCustomers.slice(0, 10).forEach((customer) => {
    csvContent += csvRow([customer.name, customer.email, customer.orders, customer.totalSpent])
  })

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.setAttribute('href', url)
  link.setAttribute('download', `analytics-report-${snapshot.selectedPeriod}-${Date.now()}.csv`)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function downloadAnalyticsPdf(snapshot: AnalyticsReportSnapshot) {
  const [{ default: JsPDF }, { renderAnalyticsPdf }, { loadReceiptPdfFonts }, logoDataUrl] =
    await Promise.all([
      import('jspdf'),
      import('~/utils/analytics-report-pdf'),
      import('~/utils/receipt-pdf'),
      snapshot.companyLogoUrl ? loadImageDataUrl(snapshot.companyLogoUrl) : null,
    ])
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  renderAnalyticsPdf(doc, snapshot, { fonts: await loadReceiptPdfFonts(), logoDataUrl })
  doc.save(`analytics-report-${snapshot.selectedPeriod}-${Date.now()}.pdf`)
}
