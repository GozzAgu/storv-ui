import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import SPageHeader from '~/components/s/SPageHeader.vue'
import { SHELL_PAGE_TITLE_KEY, sameShellLabel } from '~/utils/shell-nav'

const stubs = { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } }

function mountHeader(shellTitle: string, options: Record<string, unknown> = {}) {
  return mount(SPageHeader, {
    global: { stubs, provide: { [SHELL_PAGE_TITLE_KEY as symbol]: ref(shellTitle) } },
    ...options,
  })
}

describe('sameShellLabel', () => {
  it('ignores case, spacing and & vs and', () => {
    expect(sameShellLabel('Returns & write-offs', 'returns  and write-offs')).toBe(true)
    expect(sameShellLabel('Customers', 'Customers')).toBe(true)
    expect(sameShellLabel('Lagos · Categories', 'Inventory')).toBe(false)
    expect(sameShellLabel('', '')).toBe(false)
  })
})

describe('SPageHeader', () => {
  it('drops the whole header when it only repeats the top bar title', () => {
    const wrapper = mountHeader('Customers', { props: { title: 'Customers' } })
    expect(wrapper.classes()).toContain('s-page-header--bare')
  })

  it('keeps actions when the title repeats the top bar', () => {
    const wrapper = mountHeader('Customers', {
      props: { title: 'Customers' },
      slots: { actions: '<button>Add</button>' },
    })
    expect(wrapper.classes()).toContain('s-page-header--title-in-shell')
    expect(wrapper.classes()).not.toContain('s-page-header--bare')
  })

  it('hides an eyebrow that repeats the top bar but keeps a different title', async () => {
    const wrapper = mountHeader('Inventory', {
      props: { title: 'Onitsha · Categories' },
      slots: { eyebrow: '<p class="s-page-header__eyebrow">Inventory</p>' },
    })
    await nextTick()
    expect(wrapper.classes()).toContain('s-page-header--eyebrow-in-shell')
    expect(wrapper.classes()).not.toContain('s-page-header--title-in-shell')
  })

  it('keeps a breadcrumb trail with more than the section name', async () => {
    const wrapper = mountHeader('Inventory', {
      props: { title: 'iPhone 15', back: { to: '/x', label: 'Phones' } },
      slots: { eyebrow: '<nav><a>Inventory</a> <a>Phones</a></nav>' },
    })
    await nextTick()
    expect(wrapper.classes()).not.toContain('s-page-header--eyebrow-in-shell')
  })

  it('changes nothing outside the dashboard shell', () => {
    const wrapper = mount(SPageHeader, { props: { title: 'Customers' }, global: { stubs } })
    expect(wrapper.classes()).toEqual(['s-c', 's-page-header'])
  })
})
