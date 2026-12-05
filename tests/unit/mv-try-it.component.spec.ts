import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import MvTryIt from '~/components/marketing/v2/MvTryIt.vue'

// Motion paused: the sample stays put, so each step is reached by tapping it
vi.mock('~/composables/useMarketingMotion', () => ({
  useMarketingMotion: () => ({ still: ref(true), paused: ref(true), reduced: ref(true) }),
}))

const mountDemo = () => mount(MvTryIt, { attachTo: document.body })
type Demo = ReturnType<typeof mountDemo>

const stats = (wrapper: Demo) => wrapper.findAll('.mvd__stats dd').map((dd) => dd.text())
const stock = (wrapper: Demo) => wrapper.findAll('.mvd__stock b').map((b) => b.text())
const step = (wrapper: Demo, i: number) => wrapper.findAll('.mvd__step')[i]!.trigger('click')

describe('MvTryIt', () => {
  it('starts stopped on the first step with an empty day and full stock', async () => {
    const wrapper = mountDemo()
    await nextTick()
    expect(stats(wrapper)).toEqual(['₦0', '0', '₦0'])
    expect(stock(wrapper)).toEqual(['4', '12', '20'])
    expect(wrapper.find('.mvd__device.is-picked').text()).toContain('iPhone 13')
    expect(wrapper.find('.mvd__play').attributes('aria-label')).toBe('Play the sample sale')
    wrapper.unmount()
  })

  it('shows the scan, then the trade-in and part payment', async () => {
    const wrapper = mountDemo()
    await step(wrapper, 1)
    expect(wrapper.find('.mvd__scan-code').text()).toBe('IMEI 356 938 035 643 809')
    expect(wrapper.find('.mvd__scan').text()).toContain('Not sold before')

    await step(wrapper, 2)
    // 485,000 less the 180,000 trade-in is 305,000; about half now
    expect(wrapper.find('.mvd__total b').text()).toBe('₦305,000')
    expect(wrapper.find('.mvd__paynote').text()).toContain('₦150,000 paid now')
    expect(wrapper.find('.mvd__paynote').text()).toContain('₦155,000')
    wrapper.unmount()
  })

  it('the receipt lands once, moving the day and the stock', async () => {
    const wrapper = mountDemo()
    await step(wrapper, 3)
    const bubble = wrapper.find('.mvd__bubble').text()
    expect(bubble).toContain('Receipt #1043')
    expect(bubble).toContain('Trade-in iPhone 11')
    expect(bubble).toContain('Paid ₦150,000')
    expect(bubble).toContain('Balance ₦155,000')
    expect(stats(wrapper)).toEqual(['₦305,000', '1', '₦155,000'])
    expect(stock(wrapper)).toEqual(['3', '12', '20'])

    // Looking at the receipt again does not sell the phone twice
    await step(wrapper, 0)
    await step(wrapper, 3)
    expect(stats(wrapper)).toEqual(['₦305,000', '1', '₦155,000'])
    wrapper.unmount()
  })

  it('reset puts the sample shop back and is off when there is nothing to reset', async () => {
    const wrapper = mountDemo()
    const button = () => wrapper.find('.mvd__reset')
    expect(button().attributes('disabled')).toBeDefined()
    await step(wrapper, 3)
    expect(button().attributes('disabled')).toBeUndefined()
    await button().trigger('click')
    expect(stock(wrapper)).toEqual(['4', '12', '20'])
    expect(stats(wrapper)).toEqual(['₦0', '0', '₦0'])
    expect(wrapper.find('.mvd__pick').exists()).toBe(true)
    expect(button().attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('plays through to the next sale when started', async () => {
    vi.useFakeTimers()
    // No observer, so the demo counts as on screen
    vi.stubGlobal('IntersectionObserver', undefined)
    const wrapper = mountDemo()
    await nextTick()
    await wrapper.find('.mvd__play').trigger('click')
    expect(wrapper.find('.mvd__play').attributes('aria-label')).toBe('Pause the sample sale')
    // Pick, scan, trade-in and receipt, then the next sale begins
    for (const ms of [2400, 2600, 3400, 4000]) {
      await vi.advanceTimersByTimeAsync(ms)
    }
    expect(stats(wrapper)[1]).toBe('1')
    expect(wrapper.find('.mvd__device.is-picked').text()).toContain('Sneakers')
    wrapper.unmount()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
})
