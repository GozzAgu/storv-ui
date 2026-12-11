import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearFormDraft,
  FORM_DRAFT_MAX_AGE_MS,
  loadFormDraft,
  saveFormDraft,
} from '~/utils/form-draft'

const KEY = 'test:category-draft:owner:store-1'

describe('form drafts', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('brings back what was saved, with when it was saved', () => {
    saveFormDraft(KEY, { name: 'Chairs', description: 'Office' }, 1_000)
    expect(loadFormDraft(KEY, FORM_DRAFT_MAX_AGE_MS, 2_000)).toEqual({
      data: { name: 'Chairs', description: 'Office' },
      savedAt: 1_000,
    })
  })

  it('forgets a draft after Clear all or Cancel', () => {
    saveFormDraft(KEY, { name: 'Chairs' })
    clearFormDraft(KEY)
    expect(loadFormDraft(KEY)).toBeNull()
  })

  it('drops drafts older than the limit', () => {
    saveFormDraft(KEY, { name: 'Chairs' }, 0)
    expect(loadFormDraft(KEY, FORM_DRAFT_MAX_AGE_MS, FORM_DRAFT_MAX_AGE_MS + 1)).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('ignores broken or foreign values instead of throwing', () => {
    localStorage.setItem(KEY, '{not json')
    expect(loadFormDraft(KEY)).toBeNull()
    localStorage.setItem(KEY, JSON.stringify({ name: 'Chairs' }))
    expect(loadFormDraft(KEY)).toBeNull()
  })
})
