import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import DashboardFolderDrillPicker from '~/components/dashboard/DashboardFolderDrillPicker.vue'

const f = (id: string, name: string, parentId?: string) => ({ id, name, parentId } as never)

const folders = [
  f('phones', 'Phones'),
  f('tvs', 'TVs'),
  f('acs', 'Air Conditioners'),
  f('laptops', 'Laptops'),
  f('cases', 'Phone Cases'),
  f('fridges', 'Fridges'),
  f('p-samsung', 'Samsung', 'phones'),
  f('t-samsung', 'Samsung', 'tvs'),
  f('a-samsung', 'Samsung', 'acs'),
  f('p-apple', 'Apple', 'phones'),
]

const titles = (w: ReturnType<typeof mount>) =>
  w.findAll('.s-folder-drill__text').map((row) => row.text())

describe('DashboardFolderDrillPicker search', () => {
  it('hides the search box for short lists', () => {
    const w = mount(DashboardFolderDrillPicker, {
      props: { folders: folders.slice(0, 3), modelValue: '' },
    })
    expect(w.find('input[type="search"]').exists()).toBe(false)
  })

  it('finds subcategories at any level and says which parent each is in', async () => {
    const w = mount(DashboardFolderDrillPicker, { props: { folders, modelValue: '' } })
    await w.find('input[type="search"]').setValue('sams')
    expect(titles(w)).toEqual([
      'SamsungIn Air Conditioners · Select to use this category',
      'SamsungIn Phones · Select to use this category',
      'SamsungIn TVs · Select to use this category',
    ])
  })

  it('selects a match and clears the search', async () => {
    const w = mount(DashboardFolderDrillPicker, { props: { folders, modelValue: '' } })
    const input = w.find('input[type="search"]')
    await input.setValue('samsung')
    await w.findAll('.s-folder-drill__scroll button')[2]!.trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['t-samsung'])
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('says when nothing matches', async () => {
    const w = mount(DashboardFolderDrillPicker, { props: { folders, modelValue: '' } })
    await w.find('input[type="search"]').setValue('bicycle')
    expect(w.find('.s-pick__empty').text()).toContain('No categories match “bicycle”')
  })
})
