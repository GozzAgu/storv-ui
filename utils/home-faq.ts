import type { MkFaqItem } from '~/components/marketing/MkFaq.vue'

/** The home page FAQ: gadget questions first, every answer a line or two. */
export const HOME_FAQ: MkFaqItem[] = [
  {
    q: 'Is Storvv only for gadget stores?',
    a: 'It is built around them. Supermarkets, pharmacies, fashion and auto shops use it too.',
  },
  {
    q: 'Can I track IMEI and serials?',
    a: 'Yes. Mark IMEI or serial as unique on a category and Storvv refuses duplicates.',
  },
  {
    q: 'Can customers pay in parts?',
    a: 'Yes. Take a deposit and Storvv tracks the balance on the customer.',
  },
  {
    q: 'Do I need special hardware?',
    a: 'No. Use the phone, tablet or laptop you have. The camera scans barcodes.',
  },
  {
    q: 'What if my internet drops?',
    a: 'Keep selling. Offline sales sync as soon as you are back online.',
  },
  {
    q: 'Is Micro really free?',
    a: 'Yes. One store and up to 2 staff, with no card and no time limit.',
  },
  {
    q: 'Can I import my stock list?',
    a: 'Yes. Upload an Excel file and Storvv shows what was added or skipped.',
  },
  {
    q: 'Can I cancel any time?',
    a: 'Yes, from Settings. Nothing is deleted when you move to a smaller plan.',
  },
]
