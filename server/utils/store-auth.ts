import { createError, getHeader, readBody, type H3Event } from 'h3'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { getAdminAuth, getAdminFirestore } from '~/server/utils/firebase-admin'
import { isTwoFactorVerifiedForSession, TFA_ENABLED_CLAIM } from '~/server/utils/two-factor-claims'
import { verifyTotpCode } from '~/server/utils/two-factor'
import {
  hasAnyModuleManageAccess,
  resolveStaffPermissions,
  type LegacyStaffAccessFields,
} from '~/utils/staff-permissions'
import type { StaffPermissions } from '~/types/staff-permissions'

export interface AuthContext {
  uid: string
  email?: string
  emailVerified: boolean
  authTime: number
  twoFactorEnabled: boolean
  twoFactorVerified: boolean
  decoded: DecodedIdToken
}

export type RequireAuthOptions = {
  /** Allow authenticated users who still need to complete 2FA this session */
  allowPendingTwoFactor?: boolean
  /** Require a verified email (billing, staff, sensitive account changes) */
  requireVerifiedEmail?: boolean
}

function getBearerToken(event: H3Event): string {
  const authHeader = getHeader(event, 'authorization') || ''
  const [scheme, token] = authHeader.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    throw createError({ statusCode: 401, message: 'Missing or invalid Authorization header' })
  }
  return token
}

/**
 * Enabled if either the claim or the user doc says so. A `false` claim must not short-circuit:
 * accounts enabled before claims existed rely on the server-written doc field.
 */
export async function resolveTwoFactorEnabled(decoded: DecodedIdToken): Promise<boolean> {
  if (decoded[TFA_ENABLED_CLAIM] === true) return true

  const userSnap = await getAdminFirestore().collection('users').doc(decoded.uid).get()
  const enabled = userSnap.data()?.twoFactorEnabled === true
  // firestore.rules and storage.rules only see the claim, so an account that turned 2FA on
  // before the claim existed would reach its data with a password alone. Stamp the claim now;
  // it reaches the rules at the next token refresh (scripts/security/backfill-2fa-claims.mjs
  // does this for every such account at once).
  if (enabled) await stampTwoFactorEnabledClaim(decoded.uid)
  return enabled
}

async function stampTwoFactorEnabledClaim(uid: string): Promise<void> {
  try {
    const auth = getAdminAuth()
    const user = await auth.getUser(uid)
    const claims = { ...(user.customClaims || {}) }
    if (claims[TFA_ENABLED_CLAIM] === true) return
    claims[TFA_ENABLED_CLAIM] = true
    await auth.setCustomUserClaims(uid, claims)
  } catch (err) {
    console.error(
      JSON.stringify({ tag: 'security', alert: 'tfa-claim-stamp-failed', uid, error: String(err) })
    )
  }
}

export async function requireAuth(
  event: H3Event,
  options: RequireAuthOptions = {}
): Promise<AuthContext> {
  const token = getBearerToken(event)
  // checkRevoked: a disabled staff login or signed-out session stops working at once, not when
  // its ID token expires an hour later.
  let decoded: DecodedIdToken
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true)
  } catch (err) {
    const code = (err as { code?: string })?.code
    if (code === 'auth/user-disabled' || code === 'auth/id-token-revoked') {
      throw createError({
        statusCode: 401,
        message: 'This sign-in is no longer valid. Sign in again.',
      })
    }
    throw err
  }
  const twoFactorEnabled = await resolveTwoFactorEnabled(decoded)
  const twoFactorVerified = !twoFactorEnabled || isTwoFactorVerifiedForSession(decoded)
  const emailVerified = decoded.email_verified === true

  if (twoFactorEnabled && !twoFactorVerified && !options.allowPendingTwoFactor) {
    throw createError({
      statusCode: 403,
      message: 'Two-factor authentication required',
      data: { code: 'TFA_REQUIRED' },
    })
  }

  if (options.requireVerifiedEmail && !emailVerified) {
    throw createError({
      statusCode: 403,
      message: 'Email verification required',
      data: { code: 'EMAIL_VERIFICATION_REQUIRED' },
    })
  }

  return {
    uid: decoded.uid,
    email: decoded.email,
    emailVerified,
    authTime: decoded.auth_time,
    twoFactorEnabled,
    twoFactorVerified,
    decoded,
  }
}

/** Require a fresh TOTP code when 2FA is enabled (disable 2FA, billing, staff changes). */
export async function requireFreshTotp(auth: AuthContext, code?: string): Promise<void> {
  if (!auth.twoFactorEnabled) return

  const trimmed = code?.trim()
  if (!trimmed || trimmed.length !== 6) {
    throw createError({
      statusCode: 400,
      message: 'A 6-digit authenticator code is required for this action',
      data: { code: 'TFA_CODE_REQUIRED' },
    })
  }

  const valid = await verifyTotpCode(auth.uid, trimmed)
  if (!valid) {
    throw createError({ statusCode: 401, message: 'Invalid verification code' })
  }
}

export async function readTotpCodeFromRequest(event: H3Event): Promise<string | undefined> {
  const headerCode = getHeader(event, 'x-storvv-totp')?.trim()
  if (headerCode && /^\d{6}$/.test(headerCode)) return headerCode

  try {
    const body = (await readBody<Record<string, unknown>>(event)) || {}
    const fromBody = body.totpCode ?? body.code
    if (typeof fromBody === 'string' && /^\d{6}$/.test(fromBody.trim())) {
      return fromBody.trim()
    }
  } catch {
    /* no body */
  }

  return undefined
}

/**
 * Owner, or an active store member whose permission matrix satisfies `hasAccess` (default: any
 * manage grant across either module. the closest server-side equivalent of the old
 * role==='manager' check, now that role tiers are retired). Pass a narrower predicate (e.g.
 * `(p) => p.receipts.delete`) where the caller needs a specific grant.
 */
export async function requireStoreManageAccess(
  authUid: string,
  ownerUserId: string,
  storeId: string,
  hasAccess: (permissions: StaffPermissions) => boolean = hasAnyModuleManageAccess
): Promise<void> {
  const adminDb = getAdminFirestore()

  if (authUid === ownerUserId) return

  const memberSnap = await adminDb
    .collection('users')
    .doc(ownerUserId)
    .collection('stores')
    .doc(storeId)
    .collection('members')
    .doc(authUid)
    .get()

  if (!memberSnap.exists) {
    throw createError({ statusCode: 403, message: 'Store membership not found' })
  }

  const member = memberSnap.data() as (LegacyStaffAccessFields & { status?: string }) | undefined
  if (member?.status !== 'active' || !hasAccess(resolveStaffPermissions(member ?? {}))) {
    throw createError({ statusCode: 403, message: 'Insufficient store permissions' })
  }
}

export async function requireStoreReadAccess(
  authUid: string,
  ownerUserId: string,
  storeId: string
): Promise<void> {
  const adminDb = getAdminFirestore()
  if (authUid === ownerUserId) return

  const memberSnap = await adminDb
    .collection('users')
    .doc(ownerUserId)
    .collection('stores')
    .doc(storeId)
    .collection('members')
    .doc(authUid)
    .get()

  if (!memberSnap.exists) {
    throw createError({ statusCode: 403, message: 'Store membership not found' })
  }

  const member = memberSnap.data() as { status?: string } | undefined
  if (member?.status !== 'active') {
    throw createError({ statusCode: 403, message: 'Inactive store membership' })
  }
}

/** Stub / placeholder store APIs: caller must match authenticated uid. */
export function requireSelfUserId(auth: AuthContext, userId: string | undefined): string {
  const trimmed = userId?.trim()
  if (!trimmed) {
    throw createError({ statusCode: 400, message: 'userId is required' })
  }
  if (auth.uid !== trimmed) {
    throw createError({ statusCode: 403, message: 'Cannot act on behalf of another user' })
  }
  return trimmed
}
