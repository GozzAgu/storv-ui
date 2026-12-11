/**
 * What real Storvv customers say, shown on the home page. The section stays hidden while this
 * list is empty. Only add quotes customers have agreed to share, in their own words.
 *
 * Example:
 * {
 *   quote: 'We stopped losing track of phones between our two branches.',
 *   name: 'Ada Okafor',
 *   role: 'Owner',
 *   business: 'Ada Gadgets, Ikeja',
 * }
 */
export interface Testimonial {
  quote: string
  /** Left out to keep the customer anonymous; the credit then shows only the business. */
  name?: string
  /** Left out when we don't know it; the line then reads "Name, Business". */
  role?: string
  business: string
  /** The business's public page (e.g. Instagram); the business name links to it. */
  url?: string
  /** Optional square photo or logo in /public, e.g. '/marketing/people/ada.webp'. */
  photo?: string
  /** Optional business logo in /public, any shape, shown beside the credit. */
  logo?: { src: string; width: number; height: number }
}

export const TESTIMONIALS: Testimonial[] = [
  {
    // Sent to the Storvv team on WhatsApp; their own words, brand name capitalised.
    // Credited to the business only, so the customer stays anonymous.
    quote: 'The stress that has been removed from me with the help of Storvv is enormous.',
    business: 'Smartphonehub',
    url: 'https://www.instagram.com/smart_phone_hub/',
    logo: { src: '/marketing/customers/smartphonehub.png', width: 560, height: 332 },
  },
]
