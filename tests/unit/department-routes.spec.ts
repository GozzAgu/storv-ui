import { describe, it, expect } from 'vitest'
import {
  departmentDetailPath,
  isDepartmentsAreaPath,
  isDepartmentsNavHref,
  resolveStoreDepartmentsPath,
  storeDepartmentsPath,
} from '~/utils/department-routes'

describe('department-routes', () => {
  it('builds a branch team path', () => {
    expect(storeDepartmentsPath('store-1')).toBe('/dashboard/branches/store-1/team')
  })

  it('builds a team detail path', () => {
    expect(departmentDetailPath('store-1', 'dept-1')).toBe(
      '/dashboard/branches/store-1/team/dept-1'
    )
  })

  it('resolves branch team path with fallbacks', () => {
    expect(resolveStoreDepartmentsPath(null, 'b', 'c')).toBe('/dashboard/branches/b/team')
    expect(resolveStoreDepartmentsPath(null)).toBeNull()
  })

  it('detects team-area paths (canonical and legacy)', () => {
    expect(isDepartmentsAreaPath('/dashboard/branches/s1/team')).toBe(true)
    expect(isDepartmentsAreaPath('/dashboard/branches/s1/team/d1')).toBe(true)
    // Legacy paths still match while their redirect shims forward
    expect(isDepartmentsAreaPath('/dashboard/stores/s1/departments')).toBe(true)
    expect(isDepartmentsAreaPath('/dashboard/departments/d1')).toBe(true)
    // The branch list itself is not the team area
    expect(isDepartmentsAreaPath('/dashboard/branches')).toBe(false)
    expect(isDepartmentsAreaPath('/dashboard/receipts')).toBe(false)
  })

  it('detects team nav hrefs', () => {
    expect(isDepartmentsNavHref('/dashboard/branches/s1/team')).toBe(true)
    expect(isDepartmentsNavHref('/dashboard/departments')).toBe(true)
    expect(isDepartmentsNavHref('/dashboard/branches')).toBe(false)
  })
})
