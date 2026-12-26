/**
 * Shop rules: short house rules the owner (or a branch admin) writes for one branch, and the
 * record of which staff confirmed reading them. Mirrored by `shopRules` and
 * `shopRuleConfirmations` in firestore.rules.
 */

export const SHOP_RULE_MAX = 300

export interface ShopRule {
  id: string
  text: string
  /** Goes up each time the wording changes; staff confirm one version. */
  version: number
  /** False once removed. Kept so its confirmations still make sense. */
  active: boolean
  createdByName: string
  createdAt: string | null
  updatedByName: string
  updatedAt: string | null
}

/** Never edited or deleted, by anyone. Holds the exact wording that was confirmed. */
export interface ShopRuleConfirmation {
  id: string
  ruleId: string
  version: number
  text: string
  staffUid: string
  staffName: string
  confirmedAt: string | null
}

export interface ShopRuleReader {
  uid: string
  name: string
  /** Set when they confirmed the current wording. */
  confirmedAt: string | null
  /** Confirmed an earlier wording but not this one. */
  outdated: boolean
  /** Confirmed it, but is no longer on the team. */
  left: boolean
}

export const SHOP_RULE_EXAMPLES = [
  "Never release goods until the money shows in the shop's own account.",
  'No refund after 7 days.',
  'Call me before giving any discount above ₦10,000.',
  'Count the till with a second person before closing.',
]

/** How often staff are reminded while they have a rule to confirm. Saved on the branch. */
export const SHOP_RULE_REMINDER_OPTIONS = [
  { value: 30, label: 'Every 30 minutes' },
  { value: 60, label: 'Every hour' },
  { value: 180, label: 'Every 3 hours' },
  { value: 1440, label: 'Every day' },
  { value: 10080, label: 'Every week' },
  { value: 0, label: 'Never' },
]
export const SHOP_RULE_REMINDER_DEFAULT = 1440

export function shopRuleReminderMinutes(value: unknown): number {
  return SHOP_RULE_REMINDER_OPTIONS.some((option) => option.value === value)
    ? (value as number)
    : SHOP_RULE_REMINDER_DEFAULT
}

/** The first reminder is due straight away; 0 minutes means never. */
export function isShopRuleReminderDue(
  minutes: number,
  lastShown: number | null,
  now: number
): boolean {
  if (minutes <= 0) return false
  // A last time in the future means the device clock was changed: don't stay silent.
  if (lastShown === null || lastShown > now) return true
  return now - lastShown >= minutes * 60_000
}

export function cleanShopRuleText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function validateShopRuleText(text: string): string | null {
  const clean = cleanShopRuleText(text)
  if (!clean) return 'Write the rule first.'
  if (clean.length > SHOP_RULE_MAX) return `Keep it under ${SHOP_RULE_MAX} characters.`
  return null
}

/** One per person per wording, so a double tap can't record it twice. */
export function shopRuleConfirmationId(ruleId: string, version: number, uid: string): string {
  return `${ruleId}_${version}_${uid}`
}

export function confirmationFor(
  rule: ShopRule,
  confirmations: ShopRuleConfirmation[],
  uid: string
): ShopRuleConfirmation | null {
  return (
    confirmations.find(
      (c) => c.ruleId === rule.id && c.version === rule.version && c.staffUid === uid
    ) ?? null
  )
}

export function rulesToConfirm(
  rules: ShopRule[],
  confirmations: ShopRuleConfirmation[],
  uid: string
): ShopRule[] {
  return rules.filter((rule) => rule.active && !confirmationFor(rule, confirmations, uid))
}

/** Everyone who should have read a rule: those who haven't first, then people who have left. */
export function shopRuleReaders(
  rule: ShopRule,
  confirmations: ShopRuleConfirmation[],
  staff: Array<{ uid: string; name: string }>
): ShopRuleReader[] {
  const forRule = confirmations.filter((c) => c.ruleId === rule.id)
  const current = staff.map(({ uid, name }) => {
    const confirmed = confirmationFor(rule, confirmations, uid)
    return {
      uid,
      name,
      confirmedAt: confirmed?.confirmedAt ?? null,
      outdated: !confirmed && forRule.some((c) => c.staffUid === uid),
      left: false,
    }
  })
  const onTeam = new Set(staff.map((person) => person.uid))
  const left = forRule
    .filter((c) => c.version === rule.version && !onTeam.has(c.staffUid))
    .map((c) => ({
      uid: c.staffUid,
      name: c.staffName,
      confirmedAt: c.confirmedAt,
      outdated: false,
      left: true,
    }))
  const byName = (a: ShopRuleReader, b: ShopRuleReader) => a.name.localeCompare(b.name)
  return [
    ...current.filter((r) => !r.confirmedAt).sort(byName),
    ...current.filter((r) => r.confirmedAt).sort(byName),
    ...left.sort(byName),
  ]
}

/** Earlier wordings somebody confirmed, newest first, with who and when. */
export function earlierWordings(
  rule: ShopRule,
  confirmations: ShopRuleConfirmation[]
): Array<{ version: number; text: string; confirmations: ShopRuleConfirmation[] }> {
  const byVersion = new Map<number, ShopRuleConfirmation[]>()
  for (const c of confirmations) {
    if (c.ruleId !== rule.id || c.version >= rule.version) continue
    byVersion.set(c.version, [...(byVersion.get(c.version) ?? []), c])
  }
  return [...byVersion.entries()]
    .sort(([a], [b]) => b - a)
    .map(([version, list]) => ({ version, text: list[0]!.text, confirmations: list }))
}
