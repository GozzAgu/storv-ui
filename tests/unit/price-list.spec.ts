import { describe, expect, it } from 'vitest'
import {
  buildPriceListEntries,
  buildPriceListText,
  filterPriceListEntries,
  paginatePriceList,
  tidyProductName,
  untouchedPriceCount,
} from '~/utils/price-list'
import type { InventoryFolder, InventoryItem } from '~/stores/inventory'

const NOW = new Date('2026-12-25T12:00:00Z')
const field = (name: string, label = name) => ({ id: name, name, label, type: 'text' as const })

const phones = {
  id: 'phones',
  name: 'Phones',
  storeId: 's1',
  hasSerialNumbers: true,
  template: {
    id: 't',
    name: 't',
    description: '',
    fields: [
      field('name', 'Product'),
      field('storage', 'Storage'),
      field('colour', 'Colour'),
      field('condition', 'Condition'),
      field('imei', 'IMEI'),
      field('supplier', 'Supplier'),
    ],
  },
} as unknown as InventoryFolder

const cables = {
  id: 'cables',
  name: 'Cables',
  storeId: 's1',
  hasSerialNumbers: false,
} as unknown as InventoryFolder

let nextId = 0
const item = (over: Record<string, unknown>): InventoryItem =>
  ({
    id: `i${nextId++}`,
    folderId: 'phones',
    storeId: 's1',
    createdBy: 'u',
    createdAt: NOW,
    name: 'iPhone 13',
    storage: '128',
    condition: 'UK used',
    price: 430000,
    ...over,
  } as InventoryItem)

const build = (items: InventoryItem[], folder = phones) =>
  buildPriceListEntries([folder], { [folder.id]: items }, NOW)

const text = (entries: ReturnType<typeof build>) =>
  buildPriceListText({
    shopName: 'Gozz Gadgets',
    phone: '0800 000 0000',
    date: NOW,
    entries,
    formatPrice: (n) => `₦${n.toLocaleString('en-US')}`,
  })

describe('price list', () => {
  it('folds identical units into one row and lists their colours', () => {
    const entries = build([
      item({ colour: 'Black' }),
      item({ colour: 'Blue' }),
      item({ colour: 'black' }),
    ])
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ details: '128GB · UK used · Black, Blue', price: 430000 })
  })

  it('keeps units at different prices apart, dearest first', () => {
    expect(build([item({ price: 400000 }), item({})]).map((e) => e.price)).toEqual([430000, 400000])
  })

  it('never lets private details out', () => {
    const entries = build([
      item({
        name: 'iPhone 13 356938035643809',
        imei: '356938035643809',
        condition: 'Clean 35-693803-564380-9',
        supplier: 'Alhaji Musa',
        unitCost: 380000,
        quantity: 77,
      }),
    ])
    const out = JSON.stringify(entries) + text(entries)
    for (const secret of ['356938', '35-6938', 'Musa', '380000', '380,000', '77']) {
      expect(out).not.toContain(secret)
    }
  })

  it('asks for the price instead of falling back to a cost field', () => {
    const entries = build([item({ price: undefined, cost: 380000, unitCost: 380000 })])
    expect(entries[0]!.price).toBeNull()
    expect(text(entries)).toContain('*Ask for price*')
    expect(text(entries)).not.toContain('380')
  })

  it('uses the discounted price', () => {
    expect(build([item({ originalPrice: 430000, discountedPrice: 410000 })])[0]!.price).toBe(410000)
  })

  it('leaves out anything a customer cannot buy today', () => {
    expect(
      build([
        item({ dateOut: '2026-12-01' }),
        item({ pendingSaleReceiptId: 'r1' }),
        item({ sellerLoanOutId: 'l1' }),
        item({ inspectionHoldId: 'h1' }),
      ])
    ).toEqual([])
    expect(
      build(
        [
          item({ name: 'USB-C cable', quantity: 0 }),
          item({ name: 'Bread', quantity: 3, expiry: '2026-12-20' }),
        ],
        cables
      )
    ).toEqual([])
  })

  it('does not repeat a spec already in the name', () => {
    expect(build([item({ name: 'iPhone 13 128GB' })])[0]!.details).toBe('UK used')
  })

  it('only drops a spec when the whole word is in the name', () => {
    expect(build([item({ name: 'Redmi Note 13', colour: 'Red' })])[0]!.details).toContain('Red')
  })

  it.each([
    ['Apple Iphone 15', 'iPhone 15'],
    ['i phone 15promax 256 gb', 'iPhone 15 Pro Max 256GB'],
    ['IPHONE 14 PRO', 'iPhone 14 Pro'],
    ['iphone15 plus', 'iPhone 15 Plus'],
    ['iphone xr', 'iPhone XR'],
    ['apple macbook air M2', 'MacBook Air M2'],
    ['Apple Watch SE', 'Apple Watch SE'],
    ['Lexus IS 250', 'Lexus IS 250'],
    ['iPhone case', 'iPhone case'],
    ['Case for iphone 15', 'Case for iphone 15'],
  ])('tidies "%s" to "%s"', (raw, tidy) => {
    expect(tidyProductName(raw)).toBe(tidy)
  })

  it('folds different spellings of one iPhone but never different models', () => {
    const names = (...list: string[]) =>
      build(list.map((name) => item({ name }))).map((e) => e.name)
    expect(names('Apple Iphone 15', 'iphone 15', 'iPhone 15', 'iPhone 15 128 GB')).toEqual([
      'iPhone 15',
    ])
    expect(names('iPhone 15', 'iPhone 15 Pro', 'iPhone 15 Pro Max')).toHaveLength(3)
  })

  describe('cars', () => {
    const cars = {
      ...phones,
      id: 'cars',
      template: {
        ...phones.template,
        fields: [
          field('name', 'Product'),
          field('year', 'Year'),
          field('mileage', 'Mileage (km)'),
          field('gear', 'Transmission'),
          field('fuel_type', 'Fuel type'),
          field('condition', 'Condition'),
          field('chassis_number', 'Chassis Number'),
          field('engine_number', 'Engine Number'),
        ],
      },
    } as unknown as InventoryFolder
    const lexus = (over: Record<string, unknown>) =>
      item({
        name: 'Lexus IS',
        year: 2015,
        gear: 'Automatic',
        condition: 'Foreign used',
        price: 14500000,
        ...over,
      })

    it('shows car details and keeps different years apart at the same price', () => {
      const entries = build(
        [lexus({ mileage: 45000, fuel_type: 'Petrol' }), lexus({ year: 2018 })],
        cars
      )
      expect(entries.map((e) => e.details)).toEqual([
        '2015 · 45,000 km · Automatic · Petrol · Foreign used',
        '2018 · Automatic · Foreign used',
      ])
    })

    it('never shows chassis or engine numbers', () => {
      const out = JSON.stringify(
        build(
          [
            lexus({
              name: 'Lexus IS JTHBK262X75036541',
              chassis_number: 'JTHBK262X75036541',
              engine_number: '2AR1234567',
            }),
          ],
          cars
        )
      )
      expect(out).not.toMatch(/jthbk|2ar123/i)
    })
  })

  it('filters by words, category and top price', () => {
    const entries = build([
      item({}),
      item({ name: 'Galaxy S22', price: 520000 }),
      item({ price: 0 }),
    ])
    expect(filterPriceListEntries(entries, { search: 'uk iphone' })).toHaveLength(2)
    expect(filterPriceListEntries(entries, { maxPrice: 450000 }).map((e) => e.price)).toEqual([
      430000,
    ])
    expect(filterPriceListEntries(entries, { categoryId: 'cables' })).toEqual([])
  })

  it('counts only prices with no edit in 14 days', () => {
    const old = new Date('2026-12-01T12:00:00Z')
    const entries = build([
      item({ name: 'Old', createdAt: old }),
      item({ name: 'Edited', createdAt: old, updatedAt: NOW }),
      item({ name: 'No price', createdAt: old, price: 0 }),
    ])
    expect(untouchedPriceCount(entries, NOW)).toBe(1)
  })

  it('splits long lists into even pages', () => {
    const sizes = (n: number) => paginatePriceList(Array.from({ length: n })).map((p) => p.length)
    expect(sizes(0)).toEqual([])
    expect(sizes(10)).toEqual([10])
    expect(sizes(11)).toEqual([6, 5])
    expect(sizes(21)).toEqual([7, 7, 7])
  })
})
