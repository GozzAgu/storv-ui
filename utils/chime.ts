/**
 * Short UI chimes, synthesized with the Web Audio API so there is no asset to
 * download. A soft rising pair when a sign-in finishes, and a bright "cha-ching"
 * when a sale is recorded. They fail silently where audio isn't available —
 * during SSR, when autoplay is blocked, or on browsers without an AudioContext —
 * and each one obeys its own on/off preference, set per device on the Settings
 * page (someone may want sound off on a shared shop terminal).
 */
export const CHIME_KEYS = {
  signin: 'storvv:chime-signin',
  sale: 'storvv:chime-sale',
  balance: 'storvv:chime-balance',
  refund: 'storvv:chime-refund',
  scan: 'storvv:chime-scan',
  notify: 'storvv:chime-notify',
} as const

export type ChimeKind = keyof typeof CHIME_KEYS

let audioCtx: AudioContext | null = null

/** A chime kind is on unless the user has explicitly turned it off on this device. */
export function chimeEnabled(kind: ChimeKind): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(CHIME_KEYS[kind]) !== 'off'
  } catch {
    return true
  }
}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) audioCtx = new Ctx()
  void audioCtx.resume()
  return audioCtx
}

interface Note {
  freq: number
  /** Seconds after the chime starts. */
  start: number
  /** Seconds the note rings. */
  dur: number
}

function playNotes(notes: Note[], type: OscillatorType = 'sine', level = 0.16): void {
  try {
    const ctx = ensureCtx()
    if (!ctx) return
    const now = ctx.currentTime
    const master = ctx.createGain()
    master.gain.value = level
    master.connect(ctx.destination)

    for (const { freq, start, dur } of notes) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = freq
      const gain = ctx.createGain()
      const t0 = now + start
      // Smooth attack/decay so there are no clicks.
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.exponentialRampToValueAtTime(1, t0 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      osc.connect(gain)
      gain.connect(master)
      osc.start(t0)
      osc.stop(t0 + dur + 0.02)
    }
  } catch {
    /* No audio available — stay silent. */
  }
}

/**
 * Create and unlock the audio context during the sign-in gesture, so the login
 * chime can still play when the welcome loader finishes — seconds after the
 * tap, once page activation may no longer be fresh. Safe to call repeatedly.
 */
export function primeLoginChime(): void {
  if (!chimeEnabled('signin')) return
  try {
    ensureCtx()
  } catch {
    /* ignore */
  }
}

/** A gentle rising fifth (D5 → A5): "signed in". */
export function playLoginChime(): void {
  if (!chimeEnabled('signin')) return
  playNotes([
    { freq: 587.33, start: 0, dur: 0.18 },
    { freq: 880.0, start: 0.09, dur: 0.3 },
  ])
}

/** A bright two-hit "cha-ching", like a till — "money in". */
const MONEY_NOTES: Note[] = [
  // "cha" — a short, bright double-stop
  { freq: 987.77, start: 0, dur: 0.12 },
  { freq: 1318.51, start: 0, dur: 0.12 },
  // "ching" — higher, and left ringing like a register bell
  { freq: 1318.51, start: 0.12, dur: 0.5 },
  { freq: 1975.53, start: 0.12, dur: 0.5 },
]

/** "Money in" when a sale is recorded. */
export function playSaleChime(): void {
  if (!chimeEnabled('sale')) return
  playNotes(MONEY_NOTES)
}

/** "Money in" when a customer pays down an outstanding balance (same cha-ching). */
export function playBalanceChime(): void {
  if (!chimeEnabled('balance')) return
  playNotes(MONEY_NOTES)
}

/** A gentle descending pair (G5 → C5): "money out" — a refund went back. */
export function playRefundChime(): void {
  if (!chimeEnabled('refund')) return
  playNotes([
    { freq: 783.99, start: 0, dur: 0.16 },
    { freq: 523.25, start: 0.1, dur: 0.32 },
  ])
}

/** A short crisp checkout "beep" when an item is scanned or added to the cart. */
export function playScanBeep(): void {
  if (!chimeEnabled('scan')) return
  playNotes([{ freq: 1174.66, start: 0, dur: 0.08 }], 'triangle', 0.12)
}

/** A soft two-note ping when a new notification arrives. */
export function playNotifyPing(): void {
  if (!chimeEnabled('notify')) return
  playNotes(
    [
      { freq: 1046.5, start: 0, dur: 0.12 },
      { freq: 1396.91, start: 0.08, dur: 0.2 },
    ],
    'sine',
    0.12
  )
}
