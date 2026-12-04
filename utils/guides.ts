/**
 * Guides for gadget dealers: written to answer what they search for, with Storvv mentioned only
 * where it genuinely helps. Product claims here match the home FAQ (utils/home-faq.ts).
 * No dashes in copy; plain sentences a shop owner can act on.
 */

export interface GuideSection {
  heading: string
  paragraphs?: string[]
  list?: string[]
}

export interface Guide {
  slug: string
  title: string
  /** Search snippet and card text, under 160 characters. */
  description: string
  /** ISO date first published. */
  published: string
  minutes: number
  intro: string
  sections: GuideSection[]
  /** A free file the guide offers. */
  download?: { label: string; href: string; note: string }
}

export const STOCK_TEMPLATE_HREF = '/guides/phone-shop-stock-template.xlsx'

export const GUIDES: Guide[] = [
  {
    slug: 'track-phones-by-imei',
    title: 'How to track phones by IMEI in your shop',
    description:
      'A simple way to record every phone by IMEI, so you know what came in, what was sold and what is missing. Works with a notebook, Excel or a POS.',
    published: '2026-12-02',
    minutes: 5,
    intro:
      'Two iPhone 13s in the same colour look identical on the shelf. The IMEI is the only thing that tells them apart, which makes it the only reliable way to know which phone you sold, which one came back, and which one walked out.',
    sections: [
      {
        heading: 'What an IMEI is',
        paragraphs: [
          'Every phone that connects to a mobile network has an IMEI, a 15 digit number unique to that handset. Phones with two SIM slots have two IMEIs. Laptops and tablets without SIM slots use a serial number instead, and the same method works for them.',
          'You can find it by dialling *#06#, in the phone settings under About, on the SIM tray of many models, and on the sticker on the original box.',
        ],
      },
      {
        heading: 'Record it the moment a phone enters the shop',
        paragraphs: [
          'The habit that matters is capturing the IMEI at the door, not at the counter. If a phone is on your shelf without a recorded IMEI, you cannot prove later whether it was sold, swapped or stolen.',
        ],
        list: [
          'Dial *#06# and check the number matches the box. A mismatch means the box and phone did not start life together.',
          'Write down the model, storage, colour, condition and what you paid next to the IMEI.',
          'Note where it came from: a supplier invoice, a trade-in, or a walk in seller.',
          'Never record the same IMEI twice. A duplicate is almost always a typing mistake or a problem phone.',
        ],
      },
      {
        heading: 'Put the IMEI on every sale',
        paragraphs: [
          'When a phone is sold, the IMEI goes on the receipt and against the sale. If the customer comes back with a fault, you can confirm it is the phone you sold them before you accept a return or offer a repair.',
          'At the end of each day, the phones on your shelf should equal the phones recorded as in stock. Count by IMEI, not by model. Five iPhone 13s in the book and five on the shelf can still hide a swap.',
        ],
      },
      {
        heading: 'Notebook, Excel or a POS',
        paragraphs: [
          'A notebook works for a handful of phones but is slow to search and easy to lose. Excel is searchable but nothing stops a staff member from typing the same IMEI twice or deleting a row.',
          'In Storvv you mark IMEI or serial as unique on a category, and it refuses a duplicate. The phone camera scans the barcode on the box, so nobody types fifteen digits by hand, and every sale carries the IMEI through to the receipt.',
        ],
      },
    ],
  },
  {
    slug: 'phone-shop-stock-list-excel-template',
    title: 'Phone shop stock list: free Excel template',
    description:
      'Download a free Excel stock list for phone and gadget shops, with columns for IMEI, storage, condition and price. Ready to import into Storvv.',
    published: '2026-12-02',
    minutes: 3,
    intro:
      'If your stock lives in a notebook or in your head, a clean spreadsheet is the first step. This template has the columns gadget dealers actually need, and nothing else.',
    download: {
      label: 'Download the template (.xlsx)',
      href: STOCK_TEMPLATE_HREF,
      note: 'Free. No sign up. Opens in Excel, Google Sheets and Numbers.',
    },
    sections: [
      {
        heading: 'What the columns are for',
        list: [
          'Product name: what a customer would call it, for example iPhone 13.',
          'Brand: Apple, Samsung, HP and so on, so you can filter later.',
          'IMEI or serial: one row per device, never two rows with the same number.',
          'Storage and colour: the two things buyers ask about first.',
          'Condition: new, UK used, Nigerian used, or however your shop grades them.',
          'Price: your selling price in naira, numbers only.',
        ],
      },
      {
        heading: 'How to fill it in',
        paragraphs: [
          'Give each device its own row, even if you have ten of the same model. That is what lets you find one specific phone later. Accessories without a serial, like chargers or cases, can share a row with a quantity in the product name.',
          'Keep the price as a plain number. Typing ₦ or commas into the cell is fine in Excel, but plain numbers sort and add up without surprises.',
        ],
      },
      {
        heading: 'Moving it into Storvv',
        paragraphs: [
          'When you are ready, upload the file in Storvv and it shows you what was added and what was skipped before anything is saved. The column names in the template are ones Storvv recognises, so there is nothing to map by hand.',
          'If you would rather not do it yourself, send the file to us on WhatsApp and we will help you set it up.',
        ],
      },
    ],
  },
  {
    slug: 'phone-trade-ins-without-losing-money',
    title: 'How to take phone trade-ins without losing money',
    description:
      'A checklist for accepting swaps and trade-ins at a phone shop: what to test, what to record, and how to price the phone you take in.',
    published: '2026-12-02',
    minutes: 6,
    intro:
      'Trade-ins sell phones. A customer with an old iPhone in hand is halfway to buying a new one. But a trade-in is also you buying a used phone on the spot, and most of the money lost on swaps is lost in the first five minutes.',
    sections: [
      {
        heading: 'Check before you quote',
        list: [
          'Confirm the IMEI with *#06# and compare it with the SIM tray and box if they have one.',
          'Make sure the owner can sign out of iCloud or their Google account in front of you. A phone still locked to someone else’s account is close to worthless.',
          'Look at battery health on iPhones (Settings, Battery) and test charging.',
          'Test the screen for dead spots, the cameras, speakers, microphone, Face ID or fingerprint, and both SIM slots.',
          'Check for signs the phone has been opened: mismatched screws, a screen that sits unevenly, or a parts warning in Settings on newer iPhones.',
        ],
      },
      {
        heading: 'Price it from what you can sell it for',
        paragraphs: [
          'Start from what the phone will sell for on your shelf in its current condition, then take away what you will spend on it (a battery, a screen, cleaning) and the margin you need. That is your trade-in value. Quoting from what the customer paid for it, or from what they hope to get, is how shops end up holding phones they cannot sell at a profit.',
          'Write the agreed value down before the new sale starts, so the customer sees exactly how the price was reached.',
        ],
      },
      {
        heading: 'Record the person, not only the phone',
        paragraphs: [
          'Keep the seller’s name and phone number with the IMEI of the phone you took in. If the phone is ever reported, you can show where it came from. It also protects your staff, because every trade-in has a name against it.',
        ],
      },
      {
        heading: 'Keep the trade-in and the sale together',
        paragraphs: [
          'The cleanest record is one sale that shows the new phone, the trade-in value taken off, and what the customer paid. In Storvv the trade-in sits on the sale, the traded phone goes into your stock at the value you gave for it, and if the customer pays the rest in parts, the balance stays on their record until it is cleared.',
        ],
      },
    ],
  },
  {
    slug: 'notebook-vs-excel-vs-pos-for-phone-shops',
    title: 'Notebook, Excel or POS: what should a phone shop use?',
    description:
      'An honest comparison of notebooks, Excel and POS software for phone and gadget shops in Nigeria, and when it makes sense to switch.',
    published: '2026-12-02',
    minutes: 5,
    intro:
      'Most phone shops in Nigeria start with a notebook, move to Excel when it gets messy, and only look at a POS when something goes missing. Each one has a place. Here is how to tell which one fits your shop today.',
    sections: [
      {
        heading: 'A notebook',
        paragraphs: [
          'It costs nothing, needs no power and every staff member can use it. It works when one person runs the shop and stock is small.',
          'It breaks when you need to find something. Checking whether a particular IMEI was sold means flipping pages, and a lost or damaged book takes your records with it.',
        ],
      },
      {
        heading: 'Excel or Google Sheets',
        paragraphs: [
          'Searchable, free to start, and good for a stock list you update once a day. Many dealers keep one on a laptop in the shop.',
          'It does not stop mistakes. Two staff can type the same IMEI, a row can be deleted without anyone knowing, and the sheet does not take payment, print receipts or track who owes you money.',
        ],
      },
      {
        heading: 'A POS built for gadgets',
        paragraphs: [
          'Point of sale software records the sale and updates the stock in the same step. The things that matter for a phone shop are IMEI tracking that blocks duplicates, trade-ins on the sale, part payments with balances, and seeing every branch from one account.',
          'It is worth switching when you have more than one person selling, more than one branch, or when you have already lost a phone you cannot account for.',
        ],
      },
      {
        heading: 'Where Storvv fits',
        paragraphs: [
          'Storvv runs on the phone, tablet or laptop you already have, with no special hardware, and keeps selling when the internet drops. It is free for one store with up to two staff. You can import an existing Excel stock list in one upload, so moving over does not mean starting again.',
        ],
      },
    ],
  },
]

export function findGuide(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug)
}

export const GUIDE_PATHS = GUIDES.map((guide) => `/guides/${guide.slug}`)
