// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import {
  CAPACITOR_BOOT_SPLASH_SCRIPT,
  CAPACITOR_SHELL_INLINE_SCRIPT,
} from './utils/capacitor-shell-inline'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CLIENT_ONLY_ROUTE_PATTERNS, MARKETING_PAGE_PATHS } from './utils/marketing-paths'
import { GUIDE_PATHS } from './utils/guides'
import { buildSitemapXml } from './utils/sitemap'
export default defineNuxtConfig({
  // Dev gate: nuxt-security can't hash/nonce inline scripts under Vite dev, so its CSP would
  // block them and the app never mounts. Disable it in dev (prod build still emits hashed CSP).
  $development: { security: { enabled: false } },
  compatibilityDate: '2025-07-15',
  // Off by default so the Nuxt badge never shows on screen; run with NUXT_DEVTOOLS=true to use it.
  devtools: {
    enabled: process.env.NODE_ENV === 'development' && process.env.NUXT_DEVTOOLS === 'true',
  },
  modules: ['@pinia/nuxt', 'nuxt-security'],
  /*
   * nuxt-security owns ONLY the Content-Security-Policy. It computes hashes for our inline scripts
   * at prerender time (ssg.hashScripts) so script-src can drop 'unsafe-inline'. Every other security
   * header is handled by vercel.json and is disabled here on purpose: nuxt-security's defaults
   * (COEP require-corp, COOP same-origin, a restrictive Permissions-Policy) would break the Google
   * sign-in popup, Cloudinary/Firebase resource loads and the html5-qrcode camera scanner.
   * Note: 2.5.0 has no report-only mode, so validate on a Vercel preview deploy before promoting.
   */
  security: {
    // All request-time middlewares off: /api/* auth, CORS (see server/middleware/00-capacitor-cors.ts),
    // rate limiting and payload limits are already handled by the app.
    rateLimiter: false,
    requestSizeLimiter: false,
    xssValidator: false,
    corsHandler: false,
    allowedMethodsRestricter: false,
    csrf: false,
    hidePoweredBy: false,
    // nonce covers inline scripts on SSR/dev responses; prerendered pages swap it for the
    // per-script hashes from ssg.hashScripts. Without it, dev SSR blocks its own inline scripts.
    nonce: true,
    sri: false,
    removeLoggers: false,
    headers: {
      // Non-CSP headers stay owned by vercel.json; disable so nuxt-security emits no duplicates/defaults.
      crossOriginResourcePolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginEmbedderPolicy: false,
      originAgentCluster: false,
      referrerPolicy: false,
      strictTransportSecurity: false,
      xContentTypeOptions: false,
      xDNSPrefetchControl: false,
      xDownloadOptions: false,
      xFrameOptions: false,
      xPermittedCrossDomainPolicies: false,
      xXSSProtection: false,
      permissionsPolicy: false,
      // Mirrors the previous vercel.json CSP, minus 'unsafe-inline' in script-src (now covered by
      // per-script hashes). style-src keeps 'unsafe-inline' because Vue/Tailwind inject inline styles.
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'script-src': [
          "'self'",
          "'wasm-unsafe-eval'",
          'https://apis.google.com',
          'https://www.gstatic.com',
          'https://www.google.com',
          'https://www.googletagmanager.com',
          'https://vercel.live',
        ],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'media-src': ["'self'", 'data:', 'blob:'],
        'connect-src': [
          "'self'",
          'https://app.storvv.com',
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'wss://*.firebaseio.com',
          'https://*.firebaseapp.com',
          'https://api.cloudinary.com',
          'https://res.cloudinary.com',
          'https://*.sentry.io',
          'https://www.google-analytics.com',
          'https://*.google-analytics.com',
          'https://*.analytics.google.com',
          'https://www.googletagmanager.com',
          'https://api.exchangerate-api.com',
          'https://open.er-api.com',
          'https://vercel.live',
          'wss://ws-us3.pusher.com',
        ],
        'frame-src': [
          "'self'",
          'https://*.firebaseapp.com',
          'https://accounts.google.com',
          'https://www.google.com',
          'https://recaptcha.google.com',
          'https://forms.fillout.com',
          'https://vercel.live',
        ],
        'worker-src': ["'self'", 'blob:'],
        'manifest-src': ["'self'"],
      },
    },
    ssg: {
      // Web only: never bake the web CSP into the Capacitor native shell (NUXT_SPA=1), whose
      // WebView origin/schemes differ. The native app keeps its own platform CSP as before.
      meta: process.env.NUXT_SPA !== '1',
      hashScripts: true,
      hashStyles: false,
      exportToPresets: true,
      nitroHeaders: true,
    },
  },
  css: ['~/assets/css/main.css'],
  // Optimize CSS loading to prevent FOUC
  experimental: {
    payloadExtraction: false,
    // Avoid dev-time fetch to /_nuxt/builds/meta/dev.json (breaks E2E and static shells).
    appManifest: false,
  },
  /*
   * Web builds render the marketing pages to real HTML, so search engines and link previews
   * (WhatsApp, LinkedIn, X) see the content. App routes stay client-only via routeRules below.
   * Capacitor builds set NUXT_SPA=1 (see the cap:* scripts) and stay a pure client app.
   */
  ssr: process.env.NUXT_SPA !== '1',
  nitro: {
    // On Vercel, force the serverless output so `/api/*` is a real function (not SPA fallback).
    ...(process.env.VERCEL ? { preset: 'vercel' as const } : {}),
    prerender: {
      // Guides are listed too, so each article is built even if no page links to it yet
      routes: ['/', ...GUIDE_PATHS],
      crawlLinks: true,
    },
    // Payments V2 live gate reads docs/payments/paystack-decisions.md at runtime.
    serverAssets: [
      {
        baseName: 'payments-docs',
        dir: fileURLToPath(new URL('./docs/payments', import.meta.url)),
        pattern: 'paystack-decisions.md',
      },
    ],
  },
  /**
   * Serves Firebase's sign-in handler from our own domain, so Google redirect sign-in works in
   * browsers that block third-party storage (Safari, Firefox). Takes effect once
   * NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN is set to the app host (e.g. app.storvv.com).
   */
  routeRules: {
    // Marketing pages: rendered once at build time and served as static HTML.
    ...Object.fromEntries(
      MARKETING_PAGE_PATHS.filter(
        (path) => !(CLIENT_ONLY_ROUTE_PATTERNS as readonly string[]).includes(path)
      ).map((path) => [path, { prerender: true }])
    ),
    '/guides/**': { prerender: true },
    // The app stays a client-only SPA: Firebase auth, IndexedDB and the dashboard need the browser.
    ...Object.fromEntries(CLIENT_ONLY_ROUTE_PATTERNS.map((path) => [path, { ssr: false }])),
    // Payer pages carry a bearer token in the path: never cached, framed or sent as a referrer.
    '/pay/**': {
      ssr: false,
      headers: {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
      },
    },
    ...(process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID
      ? {
          '/__/auth/**': {
            proxy: `https://${process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID}.firebaseapp.com/__/auth/**`,
          },
          '/__/firebase/**': {
            proxy: `https://${process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID}.firebaseapp.com/__/firebase/**`,
          },
        }
      : {}),
  },
  vite: {
    plugins: [tailwindcss()],
    // Pre-bundling breaks the WASM URL that @jsquash/webp resolves next to its own module.
    optimizeDeps: {
      exclude: ['@jsquash/webp'],
    },
    css: {
      devSourcemap: false,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('firebase')) return 'vendor-firebase'
            if (id.includes('apexcharts') || id.includes('vue3-apexcharts')) return 'vendor-charts'
            if (id.includes('/xlsx/') || id.includes('xlsx')) return 'vendor-xlsx'
            if (id.includes('jspdf')) return 'vendor-jspdf'
            if (id.includes('html5-qrcode')) return 'vendor-scanner'
            if (id.includes('html2canvas')) return 'vendor-html2canvas'
          },
        },
      },
    },
  },
  runtimeConfig: {
    // Private keys (only available on server-side)
    paystackSecretKey: process.env.PAYSTACK_SECRET_KEY || '',
    // Plan amounts in kobo (NGN) - monthly base; optional Quarterly/Yearly overrides via env.
    paystackPlanMicroAmount: parseInt(process.env.PAYSTACK_PLAN_MICRO_AMOUNT || '0', 10),
    paystackPlanMediumAmount: parseInt(process.env.PAYSTACK_PLAN_MEDIUM_AMOUNT || '0', 10),
    paystackPlanEnterpriseAmount: parseInt(process.env.PAYSTACK_PLAN_ENTERPRISE_AMOUNT || '0', 10),
    paystackPlanMediumAmountQuarterly: parseInt(
      process.env.PAYSTACK_PLAN_MEDIUM_AMOUNT_QUARTERLY || '0',
      10
    ),
    paystackPlanEnterpriseAmountQuarterly: parseInt(
      process.env.PAYSTACK_PLAN_ENTERPRISE_AMOUNT_QUARTERLY || '0',
      10
    ),
    paystackPlanMediumAmountYearly: parseInt(
      process.env.PAYSTACK_PLAN_MEDIUM_AMOUNT_YEARLY || '0',
      10
    ),
    paystackPlanEnterpriseAmountYearly: parseInt(
      process.env.PAYSTACK_PLAN_ENTERPRISE_AMOUNT_YEARLY || '0',
      10
    ),
    /** Paystack subscription plan codes (PLN_xxx) for auto-renewing billing. Create matching plans in Paystack dashboard. */
    paystackPlanCodeMediumMonthly: process.env.PAYSTACK_PLAN_CODE_MEDIUM_MONTHLY || '',
    paystackPlanCodeMediumQuarterly: process.env.PAYSTACK_PLAN_CODE_MEDIUM_QUARTERLY || '',
    paystackPlanCodeMediumYearly: process.env.PAYSTACK_PLAN_CODE_MEDIUM_YEARLY || '',
    paystackPlanCodeEnterpriseMonthly: process.env.PAYSTACK_PLAN_CODE_ENTERPRISE_MONTHLY || '',
    paystackPlanCodeEnterpriseQuarterly: process.env.PAYSTACK_PLAN_CODE_ENTERPRISE_QUARTERLY || '',
    paystackPlanCodeEnterpriseYearly: process.env.PAYSTACK_PLAN_CODE_ENTERPRISE_YEARLY || '',
    // Enterprise add-ons: one monthly Paystack subscription per extra store / staff seat (kobo).
    paystackAddOnStoreAmount: parseInt(process.env.PAYSTACK_ADDON_STORE_AMOUNT || '500000', 10),
    paystackAddOnStaffAmount: parseInt(process.env.PAYSTACK_ADDON_STAFF_AMOUNT || '100000', 10),
    paystackPlanCodeAddOnStore: process.env.PAYSTACK_PLAN_CODE_ADDON_STORE || '',
    /**
     * Grandfathered plans: subscribers on an old price keep renewing at it. A comma list of
     * PLN_code:plan:cycle:amountKobo, e.g. PLN_abc:storvv_enterprise:monthly:2500000.
     */
    paystackLegacyPlans: process.env.PAYSTACK_LEGACY_PLANS || '',
    paystackPlanCodeAddOnStaff: process.env.PAYSTACK_PLAN_CODE_ADDON_STAFF || '',
    // Platform fee (%) retained by Storvv on each payment-link sale (Paystack subaccount percentage_charge).
    paymentLinkPlatformFeePercent: parseFloat(process.env.PAYMENT_LINK_PLATFORM_FEE_PERCENT || '0'),
    firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
    firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFromEmail: process.env.RESEND_FROM_EMAIL || 'receipts@storvv.com',
    /** Where "Book a walkthrough" requests are emailed. */
    demoLeadsNotifyEmail: process.env.DEMO_LEADS_NOTIFY_EMAIL || 'hello@storvv.com',
    /** Comma-separated sign-in emails of Storvv team members who can see demo insights. */
    storvvTeamEmails: process.env.STORVV_TEAM_EMAILS || '',
    whatsappCloudAccessToken: process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '',
    whatsappCloudPhoneNumberId: process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || '',
    whatsappCloudApiVersion: process.env.WHATSAPP_CLOUD_API_VERSION || 'v21.0',
    // Public keys (exposed to client-side)
    public: {
      /** Optional calendar link (Cal.com, Calendly…) offered after a walkthrough request. */
      bookingUrl: process.env.NUXT_PUBLIC_BOOKING_URL || '',
      /** Sales WhatsApp number in international format (digits only). */
      salesWhatsapp: process.env.NUXT_PUBLIC_SALES_WHATSAPP || '2349163070964',
      appVersion: '0.1',
      /** Comma-separated extra hostnames treated like www (marketing-only), e.g. preview domains */
      marketingHosts: (process.env.NUXT_PUBLIC_MARKETING_HOSTS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      /** App subdomain hostname(s); default app.storvv.com */
      appHost: process.env.NUXT_PUBLIC_APP_HOST || 'app.storvv.com',
      /** Origin used when sending users from www → app (no trailing slash) */
      appOrigin: process.env.NUXT_PUBLIC_APP_ORIGIN || 'https://app.storvv.com',
      /** Google sign-in on iOS: OAuth client IDs from the Firebase project's Google Cloud console. */
      googleWebClientId: process.env.NUXT_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
      googleIosClientId: process.env.NUXT_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
      /** Local/staging QA: Settings plan switcher without Paystack (never enable in production). */
      allowDevPlanSwitcher:
        process.env.NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER === '1' ||
        process.env.NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER === 'true',
      paystackPublicKey: process.env.NUXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '',
      /** Payments V2 screens. The server gate (PAYMENTS_V2_ENABLED) still decides; routes 404 when off. */
      paymentsV2: process.env.NUXT_PUBLIC_PAYMENTS_V2 === '1',
      /** Trade partners between businesses. Off unless NUXT_PUBLIC_TRADE=1; /api/trade routes 404 when off. */
      trade: process.env.NUXT_PUBLIC_TRADE === '1',
      /** Customer rewards screens. The server gate (LOYALTY_ENABLED) still decides; /api/loyalty routes 404 when off. */
      loyalty: process.env.NUXT_PUBLIC_LOYALTY === '1',
      /** Mirrors the server's LEGACY_PAYMENT_LINKS_ENABLED so the UI hides create actions that would 410. */
      legacyPaymentLinks: process.env.LEGACY_PAYMENT_LINKS_ENABLED === '1',
      /** Optional: base URL for a separate API server when using a static frontend. Staff creation is client-side and does not require a server. */
      apiBase: process.env.NUXT_PUBLIC_API_BASE || '',
      /** Optional Sentry DSN for client error reporting (https://sentry.io) */
      sentryDsn: process.env.NUXT_PUBLIC_SENTRY_DSN || '',
      /** Local-only: use the Firebase emulators (`npm run dev:emulators`). Refused on Vercel. */
      firebaseEmulators: process.env.NUXT_PUBLIC_FIREBASE_EMULATORS === '1',
      firebase: {
        apiKey: process.env.NUXT_PUBLIC_FIREBASE_API_KEY || '',
        authDomain: process.env.NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
        projectId: process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID || '',
        storageBucket: process.env.NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
        messagingSenderId: process.env.NUXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
        appId: process.env.NUXT_PUBLIC_FIREBASE_APP_ID || '',
        measurementId: process.env.NUXT_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
      },
      /** Unsigned uploads: create an upload preset (e.g. storvv-logos) set to "Unsigned" in Cloudinary. */
      cloudinaryCloudName:
        process.env.NUXT_PUBLIC_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || '',
      cloudinaryUploadPreset:
        process.env.NUXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET ||
        process.env.CLOUDINARY_UPLOAD_PRESET ||
        '',
    },
  },
  // Ensure proper base path for Capacitor
  app: {
    baseURL: '/',
    buildAssetsDir: '/_nuxt/',
    head: {
      meta: [
        {
          name: 'viewport',
          content:
            'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=overlays-content',
        },
        // Browser bar colour on phones; stores/theme.ts keeps it in step with light or dark.
        { id: 'theme-color-meta', name: 'theme-color', content: '#f3f4f7' },
      ],
      script: [
        {
          key: 'capacitor-native-mark',
          innerHTML: CAPACITOR_SHELL_INLINE_SCRIPT,
          tagPosition: 'head',
        },
        {
          key: 'capacitor-boot-splash',
          innerHTML: CAPACITOR_BOOT_SPLASH_SCRIPT,
          tagPosition: 'bodyOpen',
        },
      ],
      link: [
        // Sketch two mark: the .ico for older browsers, the SVG (small-size symbol) for the rest
        {
          rel: 'icon',
          href: '/favicon.ico',
          sizes: '48x48',
        },
        {
          rel: 'icon',
          type: 'image/svg+xml',
          href: '/favicon.svg',
        },
        {
          rel: 'apple-touch-icon',
          href: '/apple-touch-icon.png',
        },
      ],
    },
  },
  hooks: {
    'pages:extend'(pages) {
      const mirrored: typeof pages = []
      for (const page of pages) {
        if (page.path?.startsWith('/dashboard')) {
          mirrored.push({
            ...page,
            name: page.name ? `demo-${String(page.name)}` : undefined,
            path: page.path.replace(/^\/dashboard/, '/demo/dashboard'),
            alias: ([] as string[])
              .concat(page.alias ?? [])
              .map((p) => p.replace(/^\/dashboard/, '/demo/dashboard')),
          })
        }
      }
      pages.push(...mirrored)
    },
    /** sitemap.xml is written as a static file at build time, dated with the build. */
    async 'nitro:build:public-assets'(nitro) {
      const xml = buildSitemapXml(new Date().toISOString().slice(0, 10))
      await writeFile(join(nitro.options.output.publicDir, 'sitemap.xml'), xml)
    },
  },
})
