import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import SellerLoanDetailsDrawer from '~/components/seller-loans/SellerLoanDetailsDrawer.vue'
import type { SellerLoanOut } from '~/stores/sellerLoanOuts'

afterEach(() => {
  document.body.innerHTML = ''
  document.documentElement.style.overflow = ''
})

function loan(overrides: Partial<SellerLoanOut> = {}): SellerLoanOut {
  return {
    id: 'loan1',
    storeId: 'store1',
    status: 'sold',
    partyName: 'Test Borrower',
    partyPhone: '',
    partyNotes: '',
    lines: [{ inventoryItemId: 'item1', folderId: 'f1', itemSummary: 'Test Phone' }],
    createdAt: new Date('2026-12-01T10:00:00Z'),
    soldAt: new Date('2026-12-02T10:00:00Z'),
    createdBy: 'owner',
    ...overrides,
  }
}

async function mountDrawer(props: Record<string, unknown>) {
  const wrapper = mount(SellerLoanDetailsDrawer, {
    attachTo: document.body,
    global: { stubs: { NuxtLink: true } },
    props: {
      modelValue: true,
      itemRows: [{ key: 'item1', name: 'Test Phone', loading: false }],
      actions: [],
      canUndoSold: false,
      viewerUid: 'viewer',
      ...props,
    },
  })
  await nextTick()
  await nextTick()
  return wrapper
}

function buttons(): HTMLButtonElement[] {
  return Array.from(document.body.querySelectorAll('button'))
}

describe('SellerLoanDetailsDrawer', () => {
  it('shows a sold loan in a right-hand drawer with its items', async () => {
    await mountDrawer({ loan: loan() })
    const text = document.body.textContent ?? ''
    expect(text).toContain('Loan to Test Borrower')
    expect(text).toContain('Test Phone')
    expect(text).toContain('Sold by borrower')
    expect(text).not.toContain('Sold undone')
  })

  it('offers Undo sold only to someone allowed to reverse it', async () => {
    const hidden = await mountDrawer({ loan: loan(), canUndoSold: false })
    expect(buttons().some((b) => b.textContent?.includes('Undo sold'))).toBe(false)
    hidden.unmount()
    document.body.innerHTML = ''

    const shown = await mountDrawer({ loan: loan(), canUndoSold: true })
    const undo = buttons().find((b) => b.textContent?.includes('Undo sold'))!
    expect(undo).toBeDefined()
    undo.click()
    expect(shown.emitted('undo-sold')?.[0]?.[0]).toMatchObject({ id: 'loan1' })
  })

  it('marks a loan whose sale was undone, with who and why', async () => {
    await mountDrawer({
      loan: loan({
        status: 'active',
        soldAt: undefined,
        soldUndoneAt: new Date('2026-12-03T10:00:00Z'),
        soldUndoneBy: 'staff1',
        soldUndoneByName: 'Ada',
        soldUndoneReason: 'Marked the wrong loan sold',
      }),
    })
    const text = document.body.textContent ?? ''
    expect(text).toContain('Sold undone')
    expect(text).toContain('Marked sold by mistake, then undone by Ada')
    expect(text).toContain('Reason: Marked the wrong loan sold')
  })
})
