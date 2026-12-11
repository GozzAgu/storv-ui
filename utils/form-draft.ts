/**
 * Unsent form input kept in this browser, so a refresh doesn't lose it. Per device only: never
 * use it for anything that must reach the server or other people. Storage can be missing or
 * blocked (private windows, cleared site data), so every call is safe to make and just no-ops.
 */

export const FORM_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

type StoredDraft<T> = { savedAt: number; data: T }

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** The saved draft and when it was saved, or null when there is none or it has expired. */
export function loadFormDraft<T>(
  key: string,
  maxAgeMs = FORM_DRAFT_MAX_AGE_MS,
  now = Date.now()
): { data: T; savedAt: number } | null {
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredDraft<T>>
    if (typeof parsed?.savedAt !== 'number' || parsed.data === undefined) {
      store.removeItem(key)
      return null
    }
    if (now - parsed.savedAt > maxAgeMs) {
      store.removeItem(key)
      return null
    }
    return { data: parsed.data, savedAt: parsed.savedAt }
  } catch {
    return null
  }
}

export function saveFormDraft<T>(key: string, data: T, now = Date.now()): void {
  try {
    storage()?.setItem(key, JSON.stringify({ savedAt: now, data } satisfies StoredDraft<T>))
  } catch {
    // Full or blocked storage: the form still works, it just isn't kept.
  }
}

export function clearFormDraft(key: string): void {
  try {
    storage()?.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}
