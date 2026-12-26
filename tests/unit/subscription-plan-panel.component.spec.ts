import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import SubscriptionPlanPanel from '~/components/settings/SubscriptionPlanPanel.vue'
import { webBillingUrl } from '~/utils/web-billing'

vi.stubGlobal('usePreferences', () => ({ formatCurrency: (n: number) => `₦${n}` }))

const baseProps = {
  currentSubscriptionLabel: 'Enterprise',
  billingCycleLabel: 'Monthly',
  currentPriceLabel: '₦25,000',
  statusLabel: 'Active',
  subscriptionRenewalLabel: null,
  selectedBillingCycle: 'monthly' as const,
  selectedUpgradePlan: 'storvv_medium' as const,
  changePlanOptions: [
    { id: 'storvv_medium' as const, name: 'Medium', direction: 'downgrade' as const },
  ],
  upgradePricePreview: null,
  pricingLoading: false,
  canCancel: true,
  disabled: false,
  isUpgrading: false,
  isCanceling: false,
  billingHistory: [],
  addOnsAvailable: true,
  addOns: [{ id: 'ao1', label: 'Extra store', detail: '₦5,000 / month', canCancel: true }],
  addOnStoreOptions: [{ value: 's1', label: 'Main' }],
}

function mountPanel(manageOnWeb: boolean) {
  return mount(SubscriptionPlanPanel, {
    props: { ...baseProps, manageOnWeb },
    global: {
      stubs: {
        SCard: { template: '<section><slot /><slot name="footer" /></section>' },
        SBadge: { template: '<span><slot /></span>' },
        SSelect: { props: ['label'], template: '<label>{{ label }}</label>' },
        SButton: { template: '<button><slot /></button>' },
        GrowthSupportLink: { template: '<a />' },
      },
    },
  })
}

const buttons = (wrapper: ReturnType<typeof mountPanel>) =>
  wrapper.findAll('button').map((b) => b.text())

describe('SubscriptionPlanPanel', () => {
  it('compares plans as short cards and marks the current one', () => {
    const wrapper = mountPanel(false)
    const cards = wrapper.findAll('.s-plan__card')
    expect(cards.map((c) => c.find('.s-plan__card-name').text())).toEqual([
      'Micro',
      'Medium',
      'Enterprise',
    ])
    expect(wrapper.findAll('.s-plan__card.is-current')).toHaveLength(1)
    expect(wrapper.find('.s-plan__card.is-current').text()).toContain('Your plan')
    for (const card of cards) {
      expect(card.findAll('.s-plan__card-list li').length).toBeLessThanOrEqual(4)
    }
    expect(cards[0]!.text()).toContain('1 store')
    expect(cards[2]!.text()).toContain('10 staff per store')
    expect(cards[1]!.text()).toContain('1 store')
    expect(wrapper.text()).not.toContain('for as long as you stay on Medium')
  })

  it('tells Medium customers from before the change what they keep', async () => {
    const wrapper = mountPanel(false)
    await wrapper.setProps({ keepsFirstMediumTerms: true })
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain(
      'You keep 2 stores and transfers between them for as long as you stay on Medium.'
    )
    expect(wrapper.findAll('.s-plan__card')[1]!.text()).toContain('2 stores')
  })

  it('lets owners on the web switch plan and buy add-ons', () => {
    const wrapper = mountPanel(false)
    expect(buttons(wrapper)).toEqual(
      expect.arrayContaining(['Downgrade', 'Add a store', 'Add seat', 'Remove'])
    )
    expect(buttons(wrapper)).not.toContain('Open Storvv website')
  })

  it('in the iOS app, sends plan changes and add-on purchases to the website', async () => {
    const wrapper = mountPanel(true)
    const labels = buttons(wrapper)
    expect(labels).toContain('Open Storvv website')
    expect(labels).not.toContain('Downgrade')
    expect(labels).not.toContain('Add a store')
    expect(labels).not.toContain('Add seat')
    expect(labels).toEqual(expect.arrayContaining(['Remove', 'Cancel auto-renew']))

    const open = wrapper.findAll('button').find((b) => b.text() === 'Open Storvv website')!
    await open.trigger('click')
    expect(wrapper.emitted('manage-on-web')).toHaveLength(1)
  })
})

describe('webBillingUrl', () => {
  it('points at Plan & billing on the configured https origin', () => {
    expect(webBillingUrl('https://app.storvv.com/')).toBe(
      'https://app.storvv.com/dashboard/settings?tab=account#settings-subscription'
    )
  })

  it('falls back to app.storvv.com for a missing or non-https origin', () => {
    for (const origin of [undefined, '', 'http://evil.test', 'capacitor://localhost']) {
      expect(webBillingUrl(origin)).toBe(
        'https://app.storvv.com/dashboard/settings?tab=account#settings-subscription'
      )
    }
  })
})

describe('SubscriptionPlanPanel on a free trial', () => {
  const trialSummary = {
    plan: 'storvv_micro' as const,
    trialPlan: 'storvv_enterprise' as const,
    daysLeftLabel: 'Enterprise free trial · 30 days left',
    endsLabel:
      'Everything in Enterprise until Nov 16, 2026. Then you stay on Micro, free, unless you choose a plan.',
  }
  const trialProps = {
    ...baseProps,
    currentPriceLabel: null,
    billingCycleLabel: null,
    statusLabel: 'Free trial',
    canCancel: false,
    addOnsAvailable: false,
    addOns: [],
    changePlanOptions: [
      { id: 'storvv_medium' as const, name: 'Medium', direction: 'upgrade' as const },
    ],
    trialSummary,
  }
  const mountTrial = (manageOnWeb = false) =>
    mount(SubscriptionPlanPanel, {
      props: { ...trialProps, manageOnWeb },
      global: {
        stubs: {
          SCard: { template: '<section><slot /><slot name="footer" /></section>' },
          SBadge: { template: '<span><slot /></span>' },
          SSelect: { props: ['label'], template: '<label>{{ label }}</label>' },
          SButton: { template: '<button><slot /></button>' },
          GrowthSupportLink: { template: '<a />' },
        },
      },
    })

  it('shows the days left and keeps plan choice behind one link', async () => {
    const wrapper = mountTrial()
    expect(wrapper.text()).toContain('Enterprise free trial · 30 days left')
    expect(wrapper.find('#plan-switch-heading').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Cancel auto-renew')
    expect(wrapper.text()).not.toContain('Add a store')

    const link = wrapper.find('.s-plan__choose')
    expect(link.text()).toBe('Choose a plan')
    await link.trigger('click')

    expect(wrapper.find('#plan-switch-heading').exists()).toBe(true)
    expect(wrapper.find('.s-plan__choose').exists()).toBe(false)
    expect(wrapper.text()).toContain('replaces the trial')
  })

  it('names Micro as the plan you have and Enterprise as the trial', () => {
    const wrapper = mountTrial()
    expect(wrapper.find('.s-plan__name').text()).toBe('Storvv Micro')
    const [micro, , enterprise] = wrapper.findAll('.s-plan__card')
    expect(micro!.classes()).toContain('is-current')
    expect(micro!.text()).toContain('Your plan')
    expect(enterprise!.classes()).not.toContain('is-current')
    expect(enterprise!.text()).toContain('Free trial')
    expect(enterprise!.text()).not.toContain('Your plan')
  })

  it('folds the iOS website link the same way', async () => {
    const wrapper = mountTrial(true)
    expect(wrapper.find('#plan-web-heading').exists()).toBe(false)
    await wrapper.find('.s-plan__choose').trigger('click')
    expect(wrapper.find('#plan-web-heading').exists()).toBe(true)
  })
})
