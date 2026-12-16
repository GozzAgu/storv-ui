#!/usr/bin/env node
/**
 * Sets the `twoFactorEnabled` custom claim on every account whose profile (users/{uid}) has
 * `twoFactorEnabled: true` but whose login token doesn't carry the claim yet: accounts that
 * turned 2FA on before the claim existed.
 *
 * firestore.rules and storage.rules only ask for the 2FA code when the token carries this claim,
 * so until it is set these accounts reach their business data with a password alone. The server
 * stamps the claim the first time such an account calls the API (server/utils/store-auth.ts);
 * this script closes the gap for everyone at once, including accounts that haven't signed in.
 * Existing claims are kept and no 2FA sessions are added, so these accounts are asked for their
 * code at their next token refresh (within an hour).
 *
 * DRY RUN BY DEFAULT: prints counts and uids only, writes nothing. Pass --apply to write.
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT_PATH=./service-account.json node scripts/security/backfill-2fa-claims.mjs
 *   FIREBASE_SERVICE_ACCOUNT_PATH=./service-account.json node scripts/security/backfill-2fa-claims.mjs --apply
 *
 * Output goes to stdout only. Do not commit the output: it contains user IDs.
 */
import { readFileSync } from 'node:fs'
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const APPLY = process.argv.includes('--apply')
const CLAIM = 'twoFactorEnabled'

function loadCredentials() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
  }
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (!path) {
    console.error('Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON')
    process.exit(2)
  }
  return JSON.parse(readFileSync(path, 'utf8'))
}

async function main() {
  initializeApp({ credential: cert(loadCredentials()) })
  const db = getFirestore()
  const auth = getAuth()

  const enabled = await db.collection('users').where('twoFactorEnabled', '==', true).get()
  const report = {
    mode: APPLY ? 'apply' : 'dry-run',
    profilesWith2fa: enabled.size,
    alreadyClaimed: 0,
    set: [],
    missingLogin: [],
    failed: [],
  }

  for (const snap of enabled.docs) {
    const uid = snap.id
    try {
      const user = await auth.getUser(uid)
      const claims = { ...(user.customClaims || {}) }
      if (claims[CLAIM] === true) {
        report.alreadyClaimed++
        continue
      }
      if (APPLY) {
        claims[CLAIM] = true
        await auth.setCustomUserClaims(uid, claims)
      }
      report.set.push(uid)
    } catch (err) {
      if (err?.code === 'auth/user-not-found') report.missingLogin.push(uid)
      else report.failed.push({ uid, code: err?.code || 'unknown' })
    }
  }

  console.log(
    JSON.stringify(
      {
        ...report,
        setCount: report.set.length,
        note: APPLY
          ? 'Claims written. They reach each account at its next token refresh (within an hour).'
          : 'Dry run: nothing written. Re-run with --apply to set the claims listed in "set".',
      },
      null,
      2
    )
  )
  if (report.failed.length) process.exitCode = 1
}

main().catch((err) => {
  console.error(err?.message || err)
  process.exit(1)
})
