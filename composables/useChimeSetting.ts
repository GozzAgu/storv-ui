import { CHIME_KEYS, type ChimeKind } from '~/utils/chime'

/**
 * Whether a given UI chime (sign-in, or completed sale) plays on this device.
 * Each is a per-device preference in localStorage — someone may want sound off
 * on a shared shop terminal while keeping it on their own phone — so it isn't
 * synced to the account. Defaults to on.
 */
export function useChimeSetting(kind: ChimeKind) {
  const enabled = useState<boolean>(`chime-enabled:${kind}`, () => true)

  if (import.meta.client) {
    try {
      enabled.value = window.localStorage.getItem(CHIME_KEYS[kind]) !== 'off'
    } catch {
      /* localStorage unavailable — keep the default */
    }
  }

  function setEnabled(value: boolean) {
    enabled.value = value
    if (import.meta.client) {
      try {
        window.localStorage.setItem(CHIME_KEYS[kind], value ? 'on' : 'off')
      } catch {
        /* ignore */
      }
    }
  }

  return { enabled, setEnabled }
}
