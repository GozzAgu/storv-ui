import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { GUIDES, GUIDE_PATHS, STOCK_TEMPLATE_HREF, findGuide } from '~/utils/guides'
import { isMarketingPath } from '~/utils/marketing-paths'
import { sitemapPaths } from '~/utils/sitemap'

describe('guides', () => {
  it('have unique slugs and search-sized descriptions', () => {
    const slugs = GUIDES.map((guide) => guide.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const guide of GUIDES) {
      expect(guide.slug, guide.slug).toMatch(/^[a-z0-9-]+$/)
      expect(guide.description.length, guide.slug).toBeLessThanOrEqual(160)
      expect(findGuide(guide.slug)).toBe(guide)
    }
  })

  it('use no em or en dashes in their copy', () => {
    expect(JSON.stringify(GUIDES)).not.toMatch(/[–—]/)
  })

  it('stay on the marketing site and are in the sitemap', () => {
    expect(isMarketingPath('/guides')).toBe(true)
    for (const path of GUIDE_PATHS) {
      expect(isMarketingPath(path), path).toBe(true)
      expect(sitemapPaths(), path).toContain(path)
    }
  })

  it('offer a stock template the Excel import understands', () => {
    const file = resolve(process.cwd(), 'public', STOCK_TEMPLATE_HREF.slice(1))
    expect(existsSync(file)).toBe(true)
    const book = XLSX.read(readFileSync(file))
    const [header] = XLSX.utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]!]!, {
      header: 1,
    })
    expect(header).toEqual([
      'Product name',
      'Brand',
      'IMEI',
      'Storage',
      'Colour',
      'Condition',
      'Price',
    ])
    // The import treats any column mentioning price, cost or amount as the price: keep it to one
    expect(header!.filter((name) => /price|cost|amount/i.test(name))).toHaveLength(1)
  })
})
