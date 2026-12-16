import type { StorefrontSocialLinks } from '~/types/storefront'

/**
 * Social links on a public storefront are typed by the shop, so only plain https addresses on the
 * matching network are shown (a website may be any https address). Anything else, such as a
 * javascript: or data: link or a look-alike domain, is dropped rather than linked.
 */
const NETWORK_HOSTS: Record<Exclude<keyof StorefrontSocialLinks, 'website'>, string[]> = {
  instagram: ['instagram.com', 'instagr.am'],
  facebook: ['facebook.com', 'fb.com', 'fb.me'],
  tiktok: ['tiktok.com'],
}

function hostMatches(host: string, allowed: string[]): boolean {
  return allowed.some((h) => host === h || host.endsWith(`.${h}`))
}

export function safeSocialUrl(
  network: keyof StorefrontSocialLinks,
  value: unknown
): string | undefined {
  if (typeof value !== 'string') return undefined
  const raw = value.trim()
  if (!raw || raw.length > 300) return undefined
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' || url.username || url.password) return undefined
  const host = url.hostname.toLowerCase()
  if (network !== 'website' && !hostMatches(host, NETWORK_HOSTS[network])) return undefined
  return url.toString()
}

export function safeSocialLinks(value: unknown): StorefrontSocialLinks {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const out: StorefrontSocialLinks = {}
  for (const network of ['instagram', 'facebook', 'tiktok', 'website'] as const) {
    const url = safeSocialUrl(network, input[network])
    if (url) out[network] = url
  }
  return out
}
