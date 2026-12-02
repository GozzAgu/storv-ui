import type { MkFaqItem } from '~/components/marketing/MkFaq.vue'

/** The home page FAQ, shared by the live home page and the redesign preview. */
export const HOME_FAQ: MkFaqItem[] = [
  {
    q: 'Is Micro really free?',
    a: 'Yes. One store, up to 2 staff, inventory, sales, receipts, customers and returns. No card, no time limit.',
  },
  {
    q: 'What do Medium and Enterprise add?',
    a: 'Medium: a second store, transfers between them, reports, sales leads, customer balances, supplier returns and 50 WhatsApp receipts a month. Enterprise: 5 stores with 10 staff each, stock loans and unlimited WhatsApp receipts; add stores or staff seats any time. <a href="/pricing">Compare plans</a>.',
    html: true,
  },
  {
    q: 'Can I use Storvv on my phone?',
    a: 'Yes. app.storvv.com in your browser. iOS and Android apps are coming.',
  },
  {
    q: 'What if my internet drops?',
    a: 'Keep selling. Sales made offline are saved on the device and recorded as soon as you are back online. Anything that needs a manager to approve it waits for a connection.',
  },
  {
    q: 'Do I need special hardware?',
    a: 'No. Use the phone, tablet or laptop you already have. Camera barcode scan, WhatsApp or PDF receipts.',
  },
  {
    q: 'Can I import my stock list?',
    a: 'Yes. Excel (.xlsx / .xls) into any category. Storvv reports what was added or skipped.',
  },
  {
    q: 'Which payments can I record?',
    a: 'Cash, card, transfer, OPay, Moniepoint, PalmPay, Kuda, USSD, mobile money, and splits. Edit the list in Settings.',
  },
  {
    q: 'Is my data safe?',
    a: 'Sales save to the cloud as you work. Roles limit what staff see. Optional two-step sign-in. Export to Excel any time.',
  },
  {
    q: 'Can I try before signing up?',
    a: 'Yes. <a href="/?walkthrough=1">Book a free walkthrough</a> and we’ll show you around a sample shop. Or start free on Micro, no card needed.',
    html: true,
  },
  {
    q: 'Can I cancel any time?',
    a: 'Yes, from Settings. Nothing is deleted when you move to a smaller plan.',
  },
]
