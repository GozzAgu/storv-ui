import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import MkIntro from '~/components/marketing/MkIntro.vue'

vi.mock('~/composables/useMarketingSite', () => ({
  useMarketingSignupUrl: () => ({ value: '/signup' }),
}))

const route = reactive<{ query: Record<string, string> }>({ query: {} })
vi.stubGlobal('useRoute', () => route)

function mountIntro() {
  return mount(MkIntro, {
    attachTo: document.body,
    global: {
      stubs: {
        NuxtLink: { template: '<a><slot /></a>' },
        Transition: { template: '<slot />' },
      },
    },
  })
}

const expanded = (wrapper: ReturnType<typeof mountIntro>) =>
  wrapper.findAll('.mkw__head').map((head) => head.attributes('aria-expanded'))

const only = (index: number) => [0, 1, 2, 3, 4, 5].map((i) => String(i === index))

/** The title of the one trade whose details are showing. */
const openTitle = (wrapper: ReturnType<typeof mountIntro>) =>
  wrapper.find('.mkw__detail:not([hidden]) .mkw__title').text()

describe('MkIntro', () => {
  it('opens on gadget stores, with every other trade folded away', () => {
    const wrapper = mountIntro()
    expect(expanded(wrapper)).toEqual(only(0))
    expect(openTitle(wrapper)).toBe('Every phone by its IMEI')
    expect(wrapper.findAll('.mkw__detail[hidden]')).toHaveLength(5)
    wrapper.unmount()
  })

  it('ties each trade button to the details it opens', () => {
    const wrapper = mountIntro()
    for (const head of wrapper.findAll('.mkw__head')) {
      const detail = wrapper.find(`#${head.attributes('aria-controls')}`)
      expect(detail.exists()).toBe(true)
      expect(detail.attributes('aria-labelledby')).toBe(head.attributes('id'))
    }
    wrapper.unmount()
  })

  it('swaps the details, photo and tag when a trade is opened', async () => {
    const wrapper = mountIntro()
    await wrapper.find('#mku-tab-electronics').trigger('click')
    expect(expanded(wrapper)).toEqual(only(2))
    expect(openTitle(wrapper)).toBe('Big tickets, paid in parts')
    expect(wrapper.find('.mkw__photo').attributes('src')).toBe('/marketing/people/electronics.webp')
    expect(wrapper.find('.mkw__tag').text()).toContain('Electronics')
    wrapper.unmount()
  })

  it('opens the trade named in ?trade= and follows later changes', async () => {
    route.query = { trade: 'electronics' }
    const wrapper = mountIntro()
    await nextTick()
    expect(expanded(wrapper)).toEqual(only(2))

    route.query = { trade: 'accessories' }
    await nextTick()
    expect(expanded(wrapper)).toEqual(only(3))

    route.query = { trade: 'unknown' }
    await nextTick()
    expect(expanded(wrapper)).toEqual(only(3))
    route.query = {}
    wrapper.unmount()
  })

  it('plays the trades on its own, a timer on the open row moving to the next', async () => {
    route.query = {}
    const wrapper = mountIntro()
    const timer = wrapper.find('.mkw__item.is-open .mkw__progress')
    expect(timer.exists()).toBe(true)
    await timer.trigger('animationend')
    expect(expanded(wrapper)).toEqual(only(1))
    expect(wrapper.find('.mkw__item.is-open .mkw__progress').exists()).toBe(true)
    wrapper.unmount()
  })

  it('stops playing once a trade is picked', async () => {
    route.query = {}
    const wrapper = mountIntro()
    await wrapper.find('#mku-tab-laptops').trigger('click')
    expect(expanded(wrapper)).toEqual(only(1))
    expect(wrapper.find('.mkw__progress').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not play when the page is opened on a chosen trade', async () => {
    route.query = { trade: 'electronics' }
    const wrapper = mountIntro()
    await nextTick()
    expect(wrapper.find('.mkw__progress').exists()).toBe(false)
    route.query = {}
    wrapper.unmount()
  })

  it('leads with gadget trades, then other kinds of shop', () => {
    route.query = {}
    const wrapper = mountIntro()
    const tabs = wrapper.findAll('.mkw__head').map((head) => head.text())
    expect(tabs.slice(0, 4)).toEqual([
      'Phone shops',
      'Laptops & computers',
      'Electronics & appliances',
      'Accessories',
    ])
    expect(tabs.slice(4)).toEqual(['Supermarkets & groceries', 'Car dealers'])
    wrapper.unmount()
  })
})
