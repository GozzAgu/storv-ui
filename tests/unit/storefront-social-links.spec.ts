import { describe, expect, it } from 'vitest'
import { safeSocialLinks, safeSocialUrl } from '~/utils/storefront-social-links'

describe('storefront social links', () => {
  it('keeps real https links on the right network', () => {
    expect(safeSocialUrl('instagram', 'https://www.instagram.com/shop')).toBe(
      'https://www.instagram.com/shop'
    )
    expect(safeSocialUrl('tiktok', ' https://tiktok.com/@shop ')).toBe('https://tiktok.com/@shop')
    expect(safeSocialUrl('website', 'https://myshop.ng/about')).toBe('https://myshop.ng/about')
  })

  it('drops script, data, plain http and look-alike links', () => {
    expect(safeSocialUrl('instagram', 'javascript:alert(1)')).toBeUndefined()
    expect(safeSocialUrl('instagram', 'data:text/html,hi')).toBeUndefined()
    expect(safeSocialUrl('instagram', 'http://instagram.com/shop')).toBeUndefined()
    expect(safeSocialUrl('instagram', 'https://instagram.com.evil.example/shop')).toBeUndefined()
    expect(safeSocialUrl('facebook', 'https://evilfacebook.com/x')).toBeUndefined()
    expect(safeSocialUrl('website', 'https://user:pw@shop.example')).toBeUndefined()
    expect(safeSocialUrl('instagram', 'shop')).toBeUndefined()
  })

  it('cleans a whole set and ignores unknown keys', () => {
    expect(
      safeSocialLinks({
        instagram: 'javascript:alert(1)',
        website: 'https://shop.example',
        other: 'https://x.example',
      })
    ).toEqual({ website: 'https://shop.example/' })
    expect(safeSocialLinks(null)).toEqual({})
  })
})
