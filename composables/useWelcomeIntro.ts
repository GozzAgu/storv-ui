/** One-off welcome animation shown over the app right after a successful sign in. */
export interface WelcomeIntro {
  name: string
  /** Changes each time so a second sign in replays the animation */
  id: number
}

export function useWelcomeIntro() {
  const intro = useState<WelcomeIntro | null>('welcome-intro', () => null)

  function play(name: string) {
    intro.value = { name: name.trim(), id: Date.now() }
  }

  function done() {
    intro.value = null
  }

  return { intro, play, done }
}

/** First name for the greeting: profile name, then Google name, then the email's first part. */
export function welcomeFirstName(sources: {
  name?: string | null
  displayName?: string | null
  email?: string | null
}): string {
  const full = sources.name?.trim() || sources.displayName?.trim()
  if (full) return full.split(/\s+/)[0] || ''
  return sources.email?.split('@')[0] || ''
}
