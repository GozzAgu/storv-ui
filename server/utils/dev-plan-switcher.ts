/**
 * Dev/QA plan switcher gate. The switcher grants paid plans without payment, so it is refused:
 * - on Vercel production, and whenever a live Paystack key is configured;
 * - on any deploy (flagged or not) unless the Firebase project it talks to is named in
 *   DEV_PLAN_SWITCHER_PROJECT_IDS. A preview deploy that shares the production project would
 *   otherwise let any real user give their real account a paid plan.
 *
 * Allowed: local development (NODE_ENV=development, not on Vercel), the Firebase emulators, or
 * NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER=1 together with a project in that allowlist.
 *
 * `paystackSecretKey` is the key the app charges with (resolvePaystackSecretKey on the runtime
 * config); the env key is checked too, so either one being live refuses.
 */
export function isDevPlanSwitcherAllowed(
  env: NodeJS.ProcessEnv = process.env,
  paystackSecretKey = ''
): boolean {
  if (env.VERCEL_ENV === 'production') return false
  const keys = [paystackSecretKey, env.PAYSTACK_SECRET_KEY].map((k) => String(k || '').trim())
  if (keys.some((k) => k.startsWith('sk_live_'))) return false

  const usesEmulator = Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST)
  if (usesEmulator) return true

  const onVercel = Boolean(env.VERCEL || env.VERCEL_ENV)
  if (env.NODE_ENV === 'development' && !onVercel) return true

  const flag = String(env.NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER || '')
    .trim()
    .toLowerCase()
  if (flag !== '1' && flag !== 'true') return false

  const project = String(env.NUXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim()
  const allowed = String(env.DEV_PLAN_SWITCHER_PROJECT_IDS || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  return project !== '' && allowed.includes(project)
}
