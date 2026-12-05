/**
 * One CSV cell that opens safely in Excel, Numbers and Google Sheets.
 *
 * - Quotes are doubled and the value is wrapped in quotes, so commas, quotes and line breaks in
 *   a name stay inside their column.
 * - Text starting with = + - @ (or a tab or carriage return) gets a leading apostrophe, so a
 *   customer or product called `=HYPERLINK(...)` shows as text instead of running as a formula.
 * - Numbers are written as they are.
 */
export function csvCell(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (value === null || value === undefined) return ''
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/** A CSV line from cells, ending in a newline. */
export function csvRow(cells: unknown[]): string {
  return `${cells.map(csvCell).join(',')}\n`
}
