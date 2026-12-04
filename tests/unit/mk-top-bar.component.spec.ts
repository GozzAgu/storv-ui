import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import MkTopBar from '~/components/marketing/MkTopBar.vue'

vi.mock('~/composables/useMarketingSite', () => ({
  useMarketingSignupUrl: () => ({ value: 'https://app.storvv.com/signup' }),
}))

function mountBar() {
  return mount(MkTopBar, {
    global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
}

describe('MkTopBar', () => {
  it('always renders the same links, so the server and browser never disagree', () => {
    const links = mountBar()
      .findAll('.mk-topbar__links a')
      .map((link) => [link.text(), link.attributes('href')])
    expect(links[0]).toEqual(['Try the demo', '/demo'])
    expect(links[1]![0]).toBe('Chat on WhatsApp')
    expect(links[1]![1]).toContain('wa.me')
  })

  it('marks the demo link so the home page can hide it with CSS', () => {
    const demo = mountBar().find('.mk-topbar__link--demo')
    expect(demo.attributes('href')).toBe('/demo')
  })
})
