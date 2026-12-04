/**
 * Builds the free stock list template offered in the guides:
 *   node scripts/render-stock-template.mjs
 * Writes public/guides/phone-shop-stock-template.xlsx. Column names match what the Excel import
 * recognises (utils/inventory-template-from-excel.ts): one name, one price, IMEI as the serial.
 */
import XLSX from 'xlsx'

const OUT = 'public/guides/phone-shop-stock-template.xlsx'

const rows = [
  ['Product name', 'Brand', 'IMEI', 'Storage', 'Colour', 'Condition', 'Price'],
  ['iPhone 13', 'Apple', '356938035643809', '128GB', 'Midnight', 'UK used', 485000],
  ['Galaxy A54', 'Samsung', '352099001761481', '256GB', 'Black', 'New', 310000],
  ['EliteBook 840 G8', 'HP', '5CG1234XYZ', '512GB SSD', 'Silver', 'UK used', 610000],
]

const sheet = XLSX.utils.aoa_to_sheet(rows)
sheet['!cols'] = [22, 12, 20, 12, 12, 14, 12].map((wch) => ({ wch }))
const book = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(book, sheet, 'Stock')
XLSX.writeFile(book, OUT)
console.log(`✓ ${OUT}`)
