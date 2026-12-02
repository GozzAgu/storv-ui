import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MvBranches from '~/components/marketing/v2/MvBranches.vue'

function mountBranches() {
  return mount(MvBranches, {
    attachTo: document.body,
    global: { stubs: { NuxtLink: { template: '<a><slot /></a>' }, StorvvIcon: true } },
  })
}

const items = (wrapper: ReturnType<typeof mountBranches>) =>
  wrapper.findAll('.mvb__branch-meta').map((meta) => meta.text())

const branch = (wrapper: ReturnType<typeof mountBranches>, name: string) =>
  wrapper.findAll('.mvb__branch').find((b) => b.text().includes(name))!

describe('MvBranches', () => {
  it('starts with one transfer waiting to be confirmed at Abuja', () => {
    const wrapper = mountBranches()
    expect(items(wrapper)).toEqual(['214 items', '168 items', '96 items'])
    expect(wrapper.findAll('.mvb__confirm')).toHaveLength(1)
    expect(wrapper.find('.mvb__move.is-arrived').text()).toContain('Lekki')
    wrapper.unmount()
  })

  it('confirming an arrival adds the stock to the receiving branch', async () => {
    const wrapper = mountBranches()
    await wrapper.find('.mvb__confirm').trigger('click')
    expect(items(wrapper)[2]).toBe('102 items')
    expect(wrapper.find('.mvb__confirm').exists()).toBe(false)
    expect(wrapper.findAll('.mvb__move.is-done')).toHaveLength(2)
    wrapper.unmount()
  })

  it('sending takes stock from the sender, then the receiver confirms it', async () => {
    const wrapper = mountBranches()
    // Ikeja to Lekki, 12 phones, is picked to start with
    await wrapper.find('.mvb__send').trigger('click')
    expect(items(wrapper)[0]).toBe('202 items')
    expect(wrapper.findAll('.mvb__move')[0]!.text()).toContain('12 phones')

    // Without measurable paths (as in tests or reduced motion) it arrives at once
    const confirmAtLekki = wrapper.findAll('.mvb__node')[1]!.find('.mvb__confirm')
    expect(confirmAtLekki.exists()).toBe(true)
    await confirmAtLekki.trigger('click')
    expect(items(wrapper)[1]).toBe('180 items')
    wrapper.unmount()
  })

  it('picks the route by tapping branches: first the sender, then the receiver', async () => {
    const wrapper = mountBranches()
    await branch(wrapper, 'Abuja').trigger('click')
    expect(wrapper.find('.mvb__send').attributes('disabled')).toBeDefined()
    await branch(wrapper, 'Ikeja').trigger('click')
    expect(wrapper.find('.mvb__route-pick').text()).toContain('Abuja')
    expect(wrapper.find('.mvb__route-pick').text()).toContain('Ikeja')
    expect(wrapper.find('.mvb__send').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('refuses a transfer bigger than the stock the sender has', async () => {
    const wrapper = mountBranches()
    await branch(wrapper, 'Abuja').trigger('click')
    await branch(wrapper, 'Lekki').trigger('click')
    const chargers = wrapper.findAll('.mvb__item').find((b) => b.text().includes('chargers'))!
    await chargers.trigger('click')
    for (let i = 0; i < 5; i++) await wrapper.find('.mvb__send').trigger('click')
    expect(items(wrapper)[2]).toBe('16 items')
    expect(wrapper.find('.mvb__hint').text()).toContain('only has 16 items')
    wrapper.unmount()
  })

  it('reset puts the sample shop back', async () => {
    const wrapper = mountBranches()
    await wrapper.find('.mvb__send').trigger('click')
    await wrapper.find('.mvb__reset').trigger('click')
    expect(items(wrapper)).toEqual(['214 items', '168 items', '96 items'])
    expect(wrapper.findAll('.mvb__move')).toHaveLength(2)
    wrapper.unmount()
  })
})
