#!/usr/bin/env node
/**
 * One-time: cut free trials started under the old 90-day length down to 30 days.
 *
 * No trial start date is stored, but every trial stamped before the change ran 90 days, so its
 * start is `trialEndsAt - 90 days` and its 30-day end is `trialEndsAt - 60 days`. Only trials with
 * more than 30 days left are touched: a 30-day trial can never have that many, so new trials are
 * never shortened. When the 30-day end is already past (or too close), the trial ends after
 * --grace-days instead so nobody loses access without warning.
 *
 * DRY RUN by default: reads users/* and prints counts only (no document IDs). Writes nothing.
 * With --apply it moves `trialEndsAt` earlier on each eligible owner doc, and only there.
 *
 * Usage:
 *   node --env-file=.env scripts/billing/shorten-trials.mjs                   # dry run
 *   node --env-file=.env scripts/billing/shorten-trials.mjs --grace-days=7    # dry run, 7-day grace
 *   node --env-file=.env scripts/billing/shorten-trials.mjs --apply           # writes (needs sign-off)
 */
import { readFileSync } from 'node:fs'
import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

const DAY_MS = 86_400_000
const OLD_TRIAL_DAYS = 90
const NEW_TRIAL_DAYS = 30
const APPLY = process.argv.includes('--apply')
const graceArg = process.argv.find((arg) => arg.startsWith('--grace-days='))
const GRACE_DAYS = graceArg ? Number(graceArg.split('=')[1]) : 3

if (!Number.isFinite(GRACE_DAYS) || GRACE_DAYS < 0) {
  console.error('--grace-days must be a number of days, 0 or more')
  process.exit(2)
}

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

function storedPlan(raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (value === 'storvv_enterprise' || value === 'enterprise') return 'storvv_enterprise'
  if (value === 'storvv_medium' || value === 'medium') return 'storvv_medium'
  return 'storvv_micro'
}

function endMs(value) {
  if (value == null) return null
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value === 'number') return value
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

/** The shortened end for a running 90-day trial, or null when it should be left alone. */
function shortenedEnd(currentEndMs, now) {
  if (currentEndMs === null || currentEndMs - now <= NEW_TRIAL_DAYS * DAY_MS) return null
  const thirtyDayEnd = currentEndMs - (OLD_TRIAL_DAYS - NEW_TRIAL_DAYS) * DAY_MS
  return Math.min(currentEndMs, Math.max(thirtyDayEnd, now + GRACE_DAYS * DAY_MS))
}

async function main() {
  const credentials = loadCredentials()
  initializeApp({ credential: cert(credentials) })
  const db = getFirestore()
  const now = Date.now()

  const users = await db.collection('users').get()
  const counts = {
    project: credentials.project_id,
    mode: APPLY ? 'apply' : 'dry run',
    graceDays: GRACE_DAYS,
    userDocs: users.size,
    owners: 0,
    paidOwners: 0,
    noRunningTrial: 0,
    thirtyDaysOrLessLeft: 0,
    eligible: 0,
    eligibleEndingAfterGrace: 0,
    written: 0,
  }
  const eligible = []

  for (const snap of users.docs) {
    const data = snap.data()
    if (data.role !== 'superAdmin') continue
    counts.owners++
    if (storedPlan(data.subscription) !== 'storvv_micro') {
      counts.paidOwners++
      continue
    }
    const current = endMs(data.trialEndsAt)
    if (current === null || current <= now) {
      counts.noRunningTrial++
      continue
    }
    const next = shortenedEnd(current, now)
    if (next === null || next >= current) {
      counts.thirtyDaysOrLessLeft++
      continue
    }
    counts.eligible++
    if (next === now + GRACE_DAYS * DAY_MS) counts.eligibleEndingAfterGrace++
    eligible.push(snap.ref)
  }

  if (APPLY) {
    for (const ref of eligible) {
      const wrote = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(ref)
        const data = fresh.data() || {}
        if (storedPlan(data.subscription) !== 'storvv_micro') return false
        const current = endMs(data.trialEndsAt)
        const next = shortenedEnd(current, now)
        if (next === null || next >= current) return false
        tx.update(ref, { trialEndsAt: Timestamp.fromMillis(next) })
        return true
      })
      if (wrote) counts.written++
    }
  }

  console.log(JSON.stringify(counts, null, 2))
}

main().catch((err) => {
  console.error('Shorten trials failed:', err?.message || err)
  process.exit(1)
})
