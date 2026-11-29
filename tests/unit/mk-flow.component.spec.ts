import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MkFlow from '~/components/marketing/MkFlow.vue'

const mountFlow = () =>
  mount(MkFlow, { global: { stubs: { Transition: { template: '<slot />' } } } })

describe('MkFlow', () => {
  it('walks through the five steps in order, each one linkable', () => {
    const wrapper = mountFlow()
    expect(wrapper.findAll('.mkflow__step').map((step) => step.attributes('id'))).toEqual([
      'flow-stock',
      'flow-sell',
      'flow-update',
      'flow-move',
      'flow-report',
    ])
  })

  it('opens on the first step and shows its screen', () => {
    const wrapper = mountFlow()
    const heads = wrapper.findAll('.mkflow__head')
    expect(heads.map((head) => head.attributes('aria-expanded'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ])
    expect(wrapper.findAll('.mkflow__detail[hidden]')).toHaveLength(4)
    expect(wrapper.find('.mkflow__img').attributes('src')).toBe('/marketing/app/inventory.webp')
  })

  it('swaps the screen and marks earlier steps done when a step is opened', async () => {
    const wrapper = mountFlow()
    await wrapper.find('#flow-tab-move').trigger('click')
    expect(wrapper.find('.mkflow__img').attributes('src')).toBe('/marketing/app/branches.webp')
    expect(wrapper.findAll('.mkflow__step.is-done')).toHaveLength(3)
    expect(wrapper.find('#flow-move').classes()).toContain('is-open')
  })

  it('tags the steps that need the Medium plan', async () => {
    const wrapper = mountFlow()
    await wrapper.find('#flow-tab-update').trigger('click')
    expect(wrapper.find('#flow-update .mkflow__plan').text()).toBe('Balances on Medium')
    await wrapper.find('#flow-tab-move').trigger('click')
    expect(wrapper.find('#flow-move .mkflow__plan').text()).toBe('Transfers on Medium')
    expect(wrapper.find('#flow-stock .mkflow__plan').exists()).toBe(false)
  })
})
