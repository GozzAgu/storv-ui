import { describe, expect, it } from 'vitest'
import {
  buildPriceListEntries,
  buildPriceListText,
  extraDetailColumns,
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

  describe('brand, model and other columns', () => {
    const shop = (name: string, ...fields: Array<Record<string, unknown>>) =>
      ({
        ...phones,
        id: 'x',
        name,
        template: { ...phones.template, fields: [field('name', 'Product'), ...fields] },
      } as unknown as InventoryFolder)
    const plain = (over: Record<string, unknown>) =>
      item({ storage: undefined, condition: undefined, ...over })

    it.each([
      ['Lexus', '', 'IS 250', 'Lexus IS 250'],
      ['Dell', 'Dell', 'Latitude 5420', 'Dell Latitude 5420'],
      ['Galaxy A15', 'Samsung', 'Galaxy A15', 'Samsung Galaxy A15'],
      ['Air Conditioners', 'LG', 'Dual Inverter', 'LG Air Conditioners Dual Inverter'],
      ['iPhone 15', 'Apple', 'iPhone 15 Pro', 'iPhone 15 Pro'],
      ['Panasonic', 'N/A', '-', 'Panasonic'],
    ])('names %s / %s / %s "%s"', (name, brand, model, expected) => {
      const folder = shop('Stock', field('brand', 'Brand'), field('f1', 'Model'))
      expect(build([plain({ name, brand, f1: model })], folder)[0]!.name).toBe(expected)
    })

    it('leads with brand and model when the product is just the category', () => {
      const folder = shop('Air Conditioner', field('hp', 'Horsepower'))
      const items = [
        plain({ name: 'Air Conditioners', brand: 'LG', model: 'Dual Inverter', hp: '1.5HP' }),
      ]
      expect(build(items, folder)[0]).toMatchObject({
        name: 'LG Dual Inverter',
        details: 'Air Conditioners · 1.5HP',
      })
    })

    it('combines one product kept in a category and its subcategory', () => {
      // The built-in "brand" column, renamed "Model" by the shop.
      const dell = {
        ...shop('Dell', { ...field('brand', 'Model') }),
        id: 'dell',
        parentId: 'x',
      } as InventoryFolder
      const laptops = shop('Laptops', field('brand', 'Brand'), field('model', 'Model'))
      const stock = {
        dell: [plain({ name: 'Dell', brand: 'XPS', price: 630000 })],
        x: [plain({ name: 'Laptops', brand: 'Dell', model: 'XPS', price: 630000 })],
      }
      const entries = buildPriceListEntries([dell, laptops], stock, NOW)
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({ name: 'Dell XPS', details: '' })
      expect(filterPriceListEntries(entries, { categoryId: 'x' })).toHaveLength(1)
      expect(filterPriceListEntries(entries, { categoryId: 'dell' })).toHaveLength(1)

      const unrelated = { ...laptops, id: 'other' } as InventoryFolder
      expect(
        buildPriceListEntries([dell, unrelated], { dell: stock.dell, other: stock.x }, NOW)
      ).toHaveLength(2)
    })

    it('does not call a fridge capacity GB', () => {
      const folder = shop('Fridges', field('capacity', 'Capacity'))
      expect(build([plain({ name: 'Fridge', capacity: 200 })], folder)[0]!.details).toBe(
        'Capacity: 200'
      )
    })

    it('offers other columns but shows them only when ticked', () => {
      const folder = shop(
        'Cars',
        field('d', 'Doors'),
        field('b', 'Bought from'),
        field('c', 'Cost of repairs'),
        { ...field('p', 'Plate'), unique: true }
      )
      const items = [plain({ name: 'Lexus', d: 4, b: 'Alhaji Musa', c: 90000, p: 'LAG-1' })]
      const stock = { x: items }
      expect(extraDetailColumns([folder], stock, NOW)).toEqual([{ key: 'doors', label: 'Doors' }])
      expect(buildPriceListEntries([folder], stock, NOW)[0]!.details).toBe('')
      const all = new Set(['doors', 'boughtfrom', 'costofrepairs', 'plate'])
      expect(buildPriceListEntries([folder], stock, NOW, all)[0]!.details).toBe('Doors: 4')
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

  it('splits long lists into as few pages as fit, evenly filled', () => {
    const sizes = (heights: number[]) =>
      paginatePriceList(heights, (height) => height, 1000).map((page) => page.length)
    const rows = (n: number) => Array.from({ length: n }, () => 100)
    expect(sizes([])).toEqual([])
    expect(sizes(rows(1))).toEqual([1])
    expect(sizes(rows(10))).toEqual([10])
    expect(sizes(rows(11))).toEqual([6, 5])
    expect(sizes(rows(21))).toEqual([7, 7, 7])
    // One tall row doesn't make the others take more room.
    expect(sizes([200, ...rows(8)])).toEqual([9])
  })
})
