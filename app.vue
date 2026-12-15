<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <ClientOnly>
    <ToastContainer />
    <WelcomeIntro />
  </ClientOnly>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import ToastContainer from '~/components/ui/ToastContainer.vue'
import WelcomeIntro from '~/components/auth/WelcomeIntro.vue'
import { isCapacitorNative, markCapacitorDocument } from '~/utils/capacitor-env'
import { dismissNativeBootSplash, hasNativeBootSplash } from '~/utils/native-boot-splash'
import { captureException } from '~/utils/observability'

/* Never leave the launch logo up if the first page fails to finish. */
const NATIVE_BOOT_SPLASH_MAX_MS = 12_000

if (import.meta.client && hasNativeBootSplash()) {
  const route = useRoute()
  // The logo stays until the first real page (sign in, sign up, or the dashboard when signed in)
  // has rendered; `/` only ever redirects on native.
  const stopWatching = useNuxtApp().hook('page:finish', () => {
    if (route.path === '/') return
    stopWatching()
    requestAnimationFrame(() => requestAnimationFrame(dismissNativeBootSplash))
  })
  setTimeout(dismissNativeBootSplash, NATIVE_BOOT_SPLASH_MAX_MS)
}

/*
 * Development only: here Nuxt delivers every stylesheet through JavaScript, so the server's HTML
 * would paint unstyled for a moment on each refresh. Keep the page hidden until the app has
 * mounted (styles are in by then), with a timer as a safety net. Production builds link the CSS
 * in the page head instead, so none of this ships.
 */
if (import.meta.dev) {
  useHead({
    style: [{ key: 'dev-no-fouc', innerHTML: 'html:not(.dev-styled){visibility:hidden}' }],
    script: [
      {
        key: 'dev-no-fouc-fallback',
        tagPosition: 'head',
        innerHTML:
          "setTimeout(function(){document.documentElement.classList.add('dev-styled')},4000)",
      },
    ],
  })
}

onMounted(() => {
  if (import.meta.dev) document.documentElement.classList.add('dev-styled')
  if (!isCapacitorNative()) return
  markCapacitorDocument()
})

// Global error handler for unhandled promise rejections
/**
 * Text of a console call, for the filters below. Vue passes Symbols (e.g. Fragment) in some
 * warnings, and `Array.join` throws on those, which would crash the app from inside a log call.
 */
function consoleMessageText(args: unknown[]): string {
  return args
    .map((arg) => {
      try {
        return String(arg)
      } catch {
        return ''
      }
    })
    .join(' ')
}

if (import.meta.client) {
  // Suppress Vercel Analytics zustand deprecation warning
  const originalWarn = console.warn
  console.warn = (...args: unknown[]) => {
    const message = consoleMessageText(args)
    // Filter out Vercel Analytics zustand deprecation warning
    if (
      message.includes('[DEPRECATED] Default export is deprecated') &&
      message.includes('zustand')
    ) {
      return // Suppress this specific warning
    }
    // Call original warn for all other messages
    originalWarn.apply(console, args)
  }

  // Suppress console.error for browser extension and Vercel feedback widget errors
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    const message = consoleMessageText(args)
    // Filter out browser extension and Vercel feedback widget errors
    if (
      message.includes('message channel closed') ||
      message.includes('listener indicated an asynchronous response') ||
      message.includes('feedback.html') ||
      message.includes('about:srcdoc')
    ) {
      return // Suppress these specific errors
    }
    // Call original error for all other messages
    originalError.apply(console, args)
  }

  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    // Check if it's the specific browser extension or Vercel feedback widget error we want to ignore
    const errorMessage = event.reason?.message || String(event.reason || '')
    const errorStack = event.reason?.stack || ''
    const fullError = errorMessage + ' ' + errorStack

    // Ignore browser extension related errors and Vercel feedback widget errors
    if (
      errorMessage.includes('message channel closed') ||
      errorMessage.includes('listener indicated an asynchronous response') ||
      fullError.includes('feedback.html') ||
      fullError.includes('about:srcdoc') ||
      event.reason?.source === 'extension' ||
      event.reason?.source === 'feedback'
    ) {
      event.preventDefault() // Prevent the error from showing in console
      event.stopPropagation() // Stop event propagation
      return
    }

    // Log other unhandled rejections for debugging and observability
    console.warn('Unhandled promise rejection:', event.reason)
    captureException(event.reason, { source: 'unhandledrejection' })
  })

  // Handle general errors
  window.addEventListener(
    'error',
    (event) => {
      // Ignore browser extension related errors and Vercel feedback widget errors
      const errorMessage = event.message || String(event.error || '')
      const errorSource = event.filename || ''
      const fullError = errorMessage + ' ' + errorSource

      if (
        errorMessage.includes('message channel closed') ||
        errorMessage.includes('listener indicated an asynchronous response') ||
        fullError.includes('feedback.html') ||
        fullError.includes('about:srcdoc') ||
        errorSource.includes('extension') ||
        errorSource.includes('feedback')
      ) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
    },
    true
  ) // Use capture phase to catch errors earlier

  // Also handle errors from iframes and other sources
  window.addEventListener(
    'error',
    (event) => {
      const errorMessage = event.message || String(event.error || '')
      const errorSource = event.filename || ''

      if (
        errorMessage.includes('message channel closed') ||
        errorMessage.includes('listener indicated an asynchronous response') ||
        errorSource.includes('feedback') ||
        errorSource.includes('about:srcdoc')
      ) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
    },
    false
  ) // Also listen in bubble phase
}
</script>
