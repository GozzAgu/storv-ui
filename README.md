# Storvv

Storvv is a point of sale and inventory app for phone, laptop and gadget stores in Nigeria. It tracks every unit by IMEI or serial number, handles trade-ins, part payments and customer balances, sends receipts on WhatsApp and email, and runs several branches from one account. Prices and billing are in naira.

One codebase serves two sites:

- **Marketing site** (`www.storvv.com`): the public pages, guides and pricing, rendered to static HTML for search engines and link previews.
- **App** (`app.storvv.com`): the signed-in dashboard, a client-only single page app backed by Firebase.

The same app is also packaged for iOS and Android with Capacitor.

---

## Contents

- [Who it is for](#who-it-is-for)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Routing: marketing host vs app host](#routing-marketing-host-vs-app-host)
- [Plans and limits](#plans-and-limits)
- [Payments and billing](#payments-and-billing)
- [Firebase](#firebase)
- [Demo mode](#demo-mode)
- [Capacitor and SPA builds](#capacitor-and-spa-builds)
- [npm scripts](#npm-scripts)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Lint, format and type checks](#lint-format-and-type-checks)
- [Marketing helper scripts](#marketing-helper-scripts)
- [Maintenance scripts](#maintenance-scripts)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [Further documentation](#further-documentation)

---

## Who it is for

Owners and staff of gadget shops: single counters, shops with a stockroom, and businesses with two or three branches. The owner signs up (the "super admin"), adds stores and staff, and gives each staff member permissions. Staff sign in with accounts the owner creates.

---

## Features

### App (`/dashboard/**`)

| Area                       | What it does                                                                                                                                                                                                       | Where to look                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Overview                   | Greeting, day totals, insights, low stock, getting started steps                                                                                                                                                   | `pages/dashboard/index.vue`, `composables/useDashboardInsights.ts`                                                       |
| Inventory                  | Folders and categories, per unit IMEI or serial tracking with duplicate checks, Excel import, bulk price and quantity edits, item timeline, stock out log and restoring removed items                              | `pages/dashboard/inventory/`, `stores/inventory.ts`, `utils/inventory-*.ts`, `server/api/inventory/`                     |
| Sales and receipts         | Quick sale and full sale, several payment tenders, discounts, part payments with later balance payments, edits, cancellations and refunds with approval PINs, PDF receipts, shareable receipt links (`/r/[token]`) | `pages/dashboard/receipts.vue`, `stores/receipts.ts`, `server/api/sales/`, `server/api/receipts/`                        |
| Offline sales              | Sales made without a connection go into an outbox and sync when back online                                                                                                                                        | `composables/useSalesOutbox.ts`, `utils/sales-outbox.ts`, `plugins/07.sales-outbox.client.ts`                            |
| Customers                  | Customer directory, balances and what each customer owes, payment reminders                                                                                                                                        | `pages/dashboard/customers.vue`, `stores/customers.ts`, `stores/customerAccounts.ts`                                     |
| Trade-ins (buybacks)       | Buy a customer's device, optionally as credit against a new one (swap-in)                                                                                                                                          | `pages/dashboard/buybacks/`, `stores/customerBuybacks.ts`, `utils/swap-in-credit.ts`                                     |
| Returns and write-offs     | Customer returns, damaged or lost stock written off                                                                                                                                                                | `pages/dashboard/returns.vue`, `stores/writeOffs.ts`, `server/api/write-offs/`                                           |
| Supplier returns           | Log defective stock and track the claim with the supplier                                                                                                                                                          | `pages/dashboard/supplier-returns.vue`, `server/api/supplier-returns/`                                                   |
| Inspection holds           | Hold units for inspection before they go back on sale                                                                                                                                                              | `stores/inspectionHolds.ts`, `server/api/inspection-holds/`                                                              |
| Seller loans               | Lend units to outside resellers until sold or returned                                                                                                                                                             | `pages/dashboard/seller-loans/`, `server/api/stock-loans/`                                                               |
| Sales leads                | Track enquiries and convert them into sales                                                                                                                                                                        | `pages/dashboard/leads/`, `stores/salesLeads.ts`                                                                         |
| Branches and transfers     | Several stores per account, branch switcher, moving stock between branches with approval                                                                                                                           | `pages/dashboard/branches.vue`, `pages/dashboard/multi-store-sync.vue`, `server/api/transfers/`                          |
| Departments and staff      | Departments per store, staff with permissions, invite emails, deactivate and reactivate                                                                                                                            | `pages/dashboard/departments/`, `composables/useStaff.ts`, `server/api/staff/`                                           |
| Analytics and activity log | Sales and stock reports, exportable, and a log of who did what                                                                                                                                                     | `pages/dashboard/analytics.vue`, `pages/dashboard/activity.vue`                                                          |
| Online storefront          | Public store page at `/store/[slug]` with product pages, customer enquiries, reservations and checkout                                                                                                             | `pages/store/`, `pages/dashboard/storefront/`, `server/api/storefront/`                                                  |
| Payment links              | Paystack links for remote sales; the newer "Payments V2" adds secure links, maker and checker confirmation, an awaiting confirmation list and till counts                                                          | `pages/dashboard/payment-links.vue`, `pages/dashboard/payments/`, `pages/pay/`, `server/api/payments/`, `docs/payments/` |
| WhatsApp                   | Receipt sharing and payment nudges, through the WhatsApp Cloud API when configured or the device share sheet otherwise, with a monthly cap on some plans                                                           | `composables/useWhatsAppMessaging.ts`, `server/api/whatsapp/`                                                            |
| Trade partners             | Business to business trading between Storvv accounts (behind a feature flag)                                                                                                                                       | `pages/dashboard/partners.vue`, `server/api/trade/`                                                                      |
| Customer rewards           | Points and tiers (behind a feature flag)                                                                                                                                                                           | `composables/useLoyalty.ts`, `server/api/loyalty/`                                                                       |
| Account and security       | Two factor authentication (TOTP), Google and Apple sign-in, biometric unlock in the native app, notifications, settings, data export                                                                               | `server/api/auth/2fa/`, `composables/useNativeBiometricLogin.ts`, `pages/dashboard/settings.vue`                         |
| Billing                    | Plan upgrades, add-ons, billing history and cancellation through Paystack                                                                                                                                          | `server/api/paystack/`, `composables/useSubscriptionBillingUi.ts`                                                        |

### Marketing site

| Page                      | Path                                                       |
| ------------------------- | ---------------------------------------------------------- |
| Home                      | `/`                                                        |
| Features                  | `/features`                                                |
| Pricing                   | `/pricing`                                                 |
| Security                  | `/security`                                                |
| Help centre               | `/help`                                                    |
| About                     | `/about`                                                   |
| Guides index and articles | `/guides`, `/guides/[slug]` (content in `utils/guides.ts`) |
| Privacy and terms         | `/privacy`, `/terms`                                       |
| Demo                      | `/demo` (see [Demo mode](#demo-mode))                      |

`/subscribe` is listed in `MARKETING_PAGE_PATHS` and as client-only, but there is no `pages/subscribe.vue` in the repo right now.

Marketing components live in `components/marketing/` (and `components/marketing/v2/`), with styles in `assets/css/marketing*.css`. SEO helpers are in `utils/marketing-seo.ts` and `composables/useMarketingSeo.ts`. "Book a walkthrough" requests post to `/api/demo/leads`.

---

## Tech stack

| Layer            | Choice                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| Framework        | Nuxt 4, Vue 3, Vue Router, TypeScript                                                                 |
| State            | Pinia (`@pinia/nuxt`)                                                                                 |
| Styling          | Tailwind CSS 4 (`@tailwindcss/vite`) plus plain CSS in `assets/css/`                                  |
| Backend          | Nitro server routes in `server/api/`, deployed as Vercel serverless functions                         |
| Data and auth    | Firebase (Auth, Firestore, Storage, Analytics on web) and `firebase-admin` on the server              |
| Payments         | Paystack (subscriptions, add-ons, payment links)                                                      |
| Email            | Resend (receipts, staff invites, alerts)                                                              |
| Rate limits      | Vercel KV / Upstash Redis (`@vercel/kv`)                                                              |
| Native           | Capacitor 8 (iOS, Android), biometric auth, secure storage, haptics, keyboard, social login           |
| Charts and files | ApexCharts, jsPDF, html2canvas, SheetJS (`xlsx`), JSZip, `html5-qrcode`, `qrcode`, `@jsquash/webp`    |
| Errors           | Sentry (`@sentry/vue`, optional)                                                                      |
| Tests            | Vitest with happy-dom and `@vue/test-utils`, `fast-check`, `@firebase/rules-unit-testing`, Playwright |
| Quality          | ESLint 9 (flat config) with `typescript-eslint` and `eslint-plugin-vue`, Prettier 2                   |

---

## Project structure

```
.
├── app.vue, error.vue, app.html  Root component, error page, HTML shell
├── assets/css/                   Global styles: main.css, design system (ds/), marketing styles
├── components/                   Vue components, grouped by area (dashboard, marketing, receipts...)
├── composables/                  use* composables: Firebase access, stores, staff, sales, billing, UI
├── config/                       firebase.config.ts
├── docs/                         Product, design, payments and setup documents
├── layouts/                      dashboard.vue and marketing.vue
├── middleware/                   Route middleware: host routing, Capacitor root, auth, guest
├── pages/                        File based routes (marketing pages, dashboard, demo, store, pay)
├── plugins/                      Client plugins: Capacitor, Firebase, observability, offline, demo
├── public/                       Static files: brand, og images, marketing shots, guides downloads
├── scripts/                      Node scripts: tests, emulators, lint, marketing assets, maintenance
├── server/                       Nitro server: api/, middleware/, utils/
├── stores/                       Pinia stores (inventory, receipts, customers, staff, demoApp...)
├── tests/                        Vitest (unit, server, integration, rules, emulator) and Playwright
├── types/                        Shared types; subscription.ts holds plans and limits
├── utils/                        Pure helpers shared by app, server and tests
├── android/, ios/                Capacitor native projects
├── firebase.json                 Firestore, Storage and emulator config
├── firestore.rules               Firestore security rules
├── firestore.indexes.json        Firestore indexes
├── storage.rules                 Storage security rules
├── capacitor.config.ts           Capacitor app config (webDir: dist)
├── nuxt.config.ts                Nuxt config: SSR, prerender, route rules, runtime config, sitemap
├── vercel.json                   Vercel crons and security headers
├── vitest.config.ts              Vitest config
└── playwright.config.ts          Playwright config
```

More detail on the main folders:

- **`pages/`**: marketing pages at the top level; the app under `pages/dashboard/`; `pages/demo/index.vue` is the demo chooser; `pages/store/[slug]/` is the public storefront; `pages/pay/` is the payer checkout; `pages/r/[token].vue` shows a shared receipt; `pages/auth/action.vue` handles Firebase email actions; `pages/dev/` holds internal design system and icon pages.
- **`components/`**: grouped by feature. Dashboard UI sits next to marketing UI (`components/marketing/`, `components/marketing/v2/`).
- **`composables/`**: Firebase wrappers (`useFirebase`, `useFirestore`, `useFirebaseAuth`, `useFirebaseStorage`), domain logic (`useStores`, `useStaff`, `useSalesApi`, `useSalesOutbox`, `usePaymentLinks`, `usePaymentsV2`), plan checks (`useSubscriptionFeatures`, `usePlanViewOnly`) and UI helpers.
- **`stores/`**: Pinia stores per domain. `stores/demoApp.ts` holds demo state.
- **`utils/`**: framework free helpers, most of them unit tested. Key files: `marketing-paths.ts`, `sitemap.ts`, `guides.ts`, `marketing-seo.ts`, `demo-*.ts`, `sales-outbox.ts`, `subscription-*.ts`, `capacitor-*.ts`.
- **`server/`**: `server/api/` holds the HTTP routes (Nitro file naming, e.g. `create.post.ts`). `server/middleware/` adds Capacitor CORS, rate limiting, the legacy payment link gate and storefront link previews. `server/utils/` holds the server logic: Firebase Admin setup, Paystack, payments, trade, staff admin, two factor, receipts, rate limiting.
- **`types/`**: shared TypeScript types. `types/subscription.ts` is the single source of truth for plans.
- **`assets/css/`**: `main.css` (loaded globally from `nuxt.config.ts`), the `ds/` design system and the marketing styles.
- **`public/`**: served as is. `public/og/` link preview image, `public/marketing/` screenshots and art, `public/guides/` downloads such as the stock template, `public/brand/` logos, `robots.txt`.
- **`scripts/`**: see [npm scripts](#npm-scripts), [Marketing helper scripts](#marketing-helper-scripts) and [Maintenance scripts](#maintenance-scripts).
- **`tests/`**: see [Testing](#testing).

---

## Routing: marketing host vs app host

One deployment answers on both hosts. `middleware/00-subdomain.global.ts` decides what each host may show:

- **Marketing host** (`www.storvv.com`, `storvv.com`, plus any host listed in `NUXT_PUBLIC_MARKETING_HOSTS`): only paths that `isMarketingPath()` in `utils/marketing-paths.ts` accepts stay. Anything else is redirected to the app origin with the same path.
- **App host** (`NUXT_PUBLIC_APP_HOST`, or any host starting with `app.`): `/` goes to `/dashboard`, or to `/demo/dashboard` during a demo session.
- **Skipped** on `localhost`, `127.0.0.1` and `*.vercel.app`, so local development and Vercel previews behave like one site.

`utils/marketing-paths.ts` exports:

- **`MARKETING_PAGE_PATHS`**: the pages that belong on www. Every page using the `marketing` layout must be listed, or visitors get bounced into the app. `tests/unit/marketing-paths.spec.ts` checks this.
- **`isMarketingPath(path)`**: the listed pages, plus `/guides/*`, `/store/*` and `/pay/*`.
- **`CLIENT_ONLY_ROUTE_PATTERNS`**: routes that must never render on the server because they need Firebase auth, IndexedDB or a payment token in the browser: `/dashboard/**`, `/signin`, `/signup`, `/forgot-password`, `/auth/**`, `/demo/**`, `/dev/**`, `/r/**`, `/store/**`, `/subscribe`.

### Rendering and prerendering (`nuxt.config.ts`)

- `ssr` is on for web builds and off when `NUXT_SPA=1` (Capacitor builds).
- `routeRules` prerenders every marketing page that is not client-only, and all of `/guides/**`.
- Every `CLIENT_ONLY_ROUTE_PATTERNS` entry gets `ssr: false`.
- `/pay/**` is client-only and sent with `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`, because the path carries a bearer token.
- `nitro.prerender` starts from `/` and every guide path, and crawls links.
- When the Firebase project is configured, `/__/auth/**` and `/__/firebase/**` are proxied to Firebase Hosting so Google redirect sign-in works in browsers that block third party storage.
- The `pages:extend` hook mirrors every `/dashboard` page under `/demo/dashboard` for the demo.
- Unknown URLs are server rendered, so they answer with a real 404.

### Sitemap (`utils/sitemap.ts`)

The `nitro:build:public-assets` hook in `nuxt.config.ts` calls `buildSitemapXml()` and writes `sitemap.xml` into the build output, dated with the build day. The sitemap lists every marketing path that is not client-only, plus every guide. Change frequency and priority come from `PAGE_HINTS`; guides default to monthly. Canonical URLs come from `canonicalUrl()` in `utils/marketing-seo.ts`.

When you add a marketing page: add it to `MARKETING_PAGE_PATHS`, give it a `PAGE_HINTS` entry if it needs one, and run `npm run test:unit`.

---

## Plans and limits

`types/subscription.ts` is the source of truth. The app, the server and the pricing pages read from it, and `firestore.rules` mirrors the effective plan logic (`normalizedOwnerPlan`), so keep them in step.

|                                                                                                                     | Micro (`storvv_micro`) | Medium (`storvv_medium`) | Enterprise (`storvv_enterprise`) |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------ | -------------------------------- |
| Price                                                                                                               | Free                   | Paid                     | Paid                             |
| Stores                                                                                                              | 1                      | 2                        | 3, plus paid extra stores        |
| Staff per store                                                                                                     | 2                      | 5                        | 5, plus paid extra seats         |
| Departments per store                                                                                               | 1                      | 10                       | Unlimited                        |
| WhatsApp sends per month                                                                                            | 10                     | 50                       | Unlimited                        |
| Analytics, activity log, customer balances, sales leads, supplier returns, full stock out history, multi store sync | No                     | Yes                      | Yes                              |
| Seller loans                                                                                                        | No                     | No                       | Yes                              |

All plans include the dashboard, inventory, receipts, returns, customers, departments, settings, notifications, WhatsApp messaging and payment links. Without full stock out history, the log shows the last `STOCK_OUT_LOG_FREE_DAYS` (30) days.

Other rules in the same file:

- **Free trial**: new owner accounts get `NEW_ACCOUNT_TRIAL_DAYS` (90) days of `TRIAL_PLAN` (Enterprise), then fall back to Micro unless they pay. The server writes `trialEndsAt`; owners cannot.
- **Effective plan**: `resolveEffectiveSubscriptionPlan()` applies the trial and drops a canceled paid plan to Micro once its paid period ends.
- **Add-ons**: Enterprise only (`ADD_ON_ELIGIBLE_PLAN`). Monthly prices are in `SUBSCRIPTION_ADD_ON_PRICES_NGN` (extra store, extra staff seat) and must match the Paystack add-on plan amounts.
- **Feature checks**: `planHasFeature()`, `getMinimumPlanForFeature()`, `getPlanLimits()`, `getStaffLimitForStore()`.
- **Plan copy**: `getPlanFeatureSummary()` and `SUBSCRIPTION_FEATURE_SUMMARY` feed the pricing comparisons.

Subscription prices themselves come from server config (see [Payments and billing](#payments-and-billing)) and are fetched by the client from `/api/paystack/plan-pricing`.

---

## Payments and billing

### Subscriptions (Paystack)

- `server/api/paystack/initialize.post.ts` starts checkout, `verify.get.ts` confirms it, and `webhook.post.ts` receives Paystack events. `sync-subscription`, `cancel-subscription`, `billing-history` and `plan-pricing` complete the set.
- Add-ons have their own routes in `server/api/paystack/addons/`. Each extra store or seat is its own monthly subscription.
- Plan amounts are in kobo and come from runtime config. Monthly, quarterly and yearly plan codes are set per plan. Old prices can be kept for existing subscribers with the legacy plans setting.
- Logic lives in `server/utils/paystack-subscription.ts`, `paystack-subscription-charge.ts`, `paystack-validation.ts`, `plan-access.ts` and `subscription-addons.ts`.
- For QA, `POST /api/dev/set-subscription` switches plans without Paystack when explicitly allowed. It always refuses when a live Paystack key is configured. Never enable it in production.

### Payment links

- **Legacy links** (`/api/pay/*`, storefront checkout, enquiry links) answer `410 Gone` unless the legacy flag is on (`server/middleware/legacy-payment-links.ts`).
- **Payments V2** (`server/api/payments/`, `server/api/paylink/`, `server/api/payment-links/`, `pages/pay/`, `pages/dashboard/payments/`): secure links, payer checkout, proof uploads, maker and checker confirmation, refunds, till counts, payout bank connection and a tamper evident audit hash chain. It is off unless both the server and public flags are on. Live Paystack keys are refused unless explicitly allowed and `docs/payments/paystack-decisions.md` is approved; that file is bundled as a server asset and read at runtime.
- Read `docs/payments/rollback.md`, `threat-model.md` and `privacy-notes.md` before changing payments.

### Scheduled jobs

`vercel.json` runs these daily crons. Each route requires the cron bearer secret.

| Route                                       | Purpose                                 |
| ------------------------------------------- | --------------------------------------- |
| `/api/cron/payments/anchor-audit`           | Anchor the payments audit chain         |
| `/api/cron/payments/proof-retention`        | Apply retention to payment proofs       |
| `/api/cron/payments/expire-links`           | Expire old payment links                |
| `/api/cron/trade/loan-reminders`            | Remind trade partners about loans       |
| `/api/cron/storefront/release-reservations` | Release expired storefront reservations |

---

## Firebase

- **Client**: `plugins/01.firebase.client.ts` and `plugins/02.firebase-auth.client.ts` start Firebase from the public runtime config. Firestore paths are built in `composables/useFirestorePaths.ts`.
- **Server**: `server/utils/firebase-admin.ts` loads Admin credentials from a service account file path, inline JSON or base64 JSON (see [Environment variables](#environment-variables)). Never commit a service account file.
- **Data model**: business data lives under the owner, e.g. `users/{ownerUid}/stores/{storeId}/...`. Staff records are found with a collection group query on `staff`.
- **Security rules**: `firestore.rules` and `storage.rules`. The rules enforce two factor sessions (`tfaSatisfied()`), plan tiers, the trial, category access, inventory pricing, loyalty, supplier returns and Payments V2 records. Plan logic must match `types/subscription.ts`.
- **Indexes**: `firestore.indexes.json`.
- **Emulators** (`firebase.json`): Auth on 9099, Firestore on 8080, Storage on 9199, Emulator UI on 4000.

### Rules tests

`npm run test:rules` runs `scripts/run-rules-tests.mjs`, which starts the Firestore and Storage emulators with `firebase emulators:exec` and runs Vitest on:

- `tests/rules/`: security rules specs using `@firebase/rules-unit-testing`.
- `tests/emulator/`: server code (Admin SDK) against the same emulators, for example payments, sales, transfers, trade and staff admin.

The emulators need Java 21. The script adds the Homebrew `openjdk@21` path when present. Set `SKIP_FIREBASE_RULES=1` to skip the run locally when Java is missing.

### Developing against the emulators

`npm run dev:emulators` runs `scripts/dev-emulators.mjs`: it starts Auth, Firestore and Storage emulators for the offline `demo-storvv` project, then `nuxi dev` with emulator mode on. Data persists in `.emulator-data/` between runs. App on port 3000, Emulator UI on port 4000. Extra arguments are passed to `nuxi dev`, for example a different port. Emulator mode is refused on Vercel.

---

## Demo mode

Visitors can try the app without signing up.

- `/demo` is the chooser (`pages/demo/index.vue`). The quick look shows one shop; the full tour shows every branch and the guided tour. `/demo?start=quick` or `/demo?start=full` goes straight in (`utils/demo-access.ts`).
- Every dashboard page is mirrored under `/demo/dashboard/**` by the `pages:extend` hook in `nuxt.config.ts`, so the demo runs the real screens.
- No Firebase account is used. `utils/demo-seed.ts` builds sample stores (Lagos, Abuja, Port Harcourt) and stock, `stores/demoApp.ts` keeps the state in `localStorage`, and `utils/demo-bridge.ts` feeds it into the normal Pinia stores and handles demo actions. A `sessionStorage` flag marks the tab as in a demo (`utils/demo-mode.ts`).
- `plugins/demo-session.client.ts` enters and leaves demo sessions.
- Anonymous usage is batched to `/api/demo/track` (`utils/demo-tracker.ts`) only when the visitor's cookie choice allows it, and never with Do Not Track or Global Privacy Control on. Storvv team members listed in server config can view it at `/dashboard/demo-insights`.
- The marketing screenshots and guide videos are captured from the demo.

---

## Capacitor and SPA builds

- `capacitor.config.ts` sets the app id, `webDir: 'dist'` and native plugin options. `dist` points at the Nuxt static output (`.output/public`).
- `NUXT_SPA=1` turns server rendering off, so `nuxt generate` produces a pure client app for the native shell. The `cap:build*` scripts set it for you.
- Server features (email, two factor, Paystack) call the hosted API. Set the API base and app origin variables before building, then rebuild in Xcode or Android Studio. `server/middleware/00-capacitor-cors.ts` allows the native origins.
- Native helpers: `plugins/00.capacitor.client.ts`, `middleware/01.capacitor-root.global.ts`, `composables/useCapacitorNativeApp.ts`, `composables/useNativeBiometricLogin.ts`, `composables/useHaptics.ts`, `utils/capacitor-*.ts` and `utils/native-*.ts`.

Typical iOS flow:

```bash
npm run cap:build:ios
```

```bash
npm run cap:open:ios
```

See `docs/ios-capacitor.md` for signing and API base details.

---

## npm scripts

Every script in `package.json`:

| Script                  | Runs                                               | What it does                                                           |
| ----------------------- | -------------------------------------------------- | ---------------------------------------------------------------------- |
| `dev`                   | `nuxt dev`                                         | Local dev server on port 3000                                          |
| `dev:emulators`         | `node scripts/dev-emulators.mjs`                   | Dev server against local Firebase emulators (needs Java 21)            |
| `build`                 | `nuxt build`                                       | Production build (server output; Vercel preset when `VERCEL` is set)   |
| `build:server`          | `nuxt build`                                       | Same as `build`                                                        |
| `build:static`          | `nuxt generate`                                    | Static generation                                                      |
| `generate`              | `nuxt generate`                                    | Same as `build:static`                                                 |
| `preview`               | `nuxt preview`                                     | Serve the last build locally                                           |
| `postinstall`           | `nuxt prepare`                                     | Generates `.nuxt` types after `npm install`                            |
| `test`                  | `playwright test`                                  | Playwright end to end tests                                            |
| `test:e2e`              | `playwright test`                                  | Same as `test`                                                         |
| `test:ui`               | `playwright test --ui`                             | Playwright UI mode                                                     |
| `test:headed`           | `playwright test --headed`                         | Playwright with a visible browser                                      |
| `test:debug`            | `playwright test --debug`                          | Playwright inspector                                                   |
| `test:unit`             | `vitest run tests/unit tests/server`               | Unit and server tests                                                  |
| `test:integration`      | `vitest run tests/integration`                     | Integration tests with injected mocks                                  |
| `test:rules`            | `node scripts/run-rules-tests.mjs`                 | Rules and emulator tests inside the Firebase emulators (needs Java 21) |
| `marketing:screenshots` | `node scripts/capture-marketing-screenshots.mjs`   | Captures marketing app screenshots from the demo                       |
| `lint`                  | `node scripts/lint-changed.mjs`                    | ESLint on files changed against `main` plus uncommitted files          |
| `lint:all`              | `eslint .`                                         | ESLint on the whole repo (not yet expected to pass)                    |
| `format`                | `prettier --write .`                               | Format everything                                                      |
| `format:check`          | `prettier --check .`                               | Check formatting (CI runs this)                                        |
| `cap:build`             | `NUXT_SPA=1 nuxt generate && npx cap sync`         | SPA build and sync to both native projects                             |
| `cap:build:ios`         | `NUXT_SPA=1 nuxt generate && npx cap sync ios`     | SPA build and sync to iOS                                              |
| `cap:build:android`     | `NUXT_SPA=1 nuxt generate && npx cap sync android` | SPA build and sync to Android                                          |
| `cap:sync`              | `npx cap sync`                                     | Copy web assets and update native plugins                              |
| `cap:copy`              | `npx cap copy`                                     | Copy web assets only                                                   |
| `cap:update`            | `npx cap update`                                   | Update native plugins only                                             |
| `cap:open:ios`          | `npx cap open ios`                                 | Open the iOS project in Xcode                                          |
| `cap:open:android`      | `npx cap open android`                             | Open the Android project in Android Studio                             |

---

## Local setup

1. **Install prerequisites**

   - Node.js 22 (the version CI uses) and npm.
   - Java 21, only for `test:rules` and `dev:emulators`. On macOS: `brew install openjdk@21`.
   - Xcode or Android Studio, only for native builds.

2. **Install dependencies** (also runs `nuxt prepare`):

   ```bash
   npm ci
   ```

3. **Create your env file** from the template and fill in your own values. Never commit it; `.gitignore` already ignores `.env` and `.env.*`.

   ```bash
   cp .env.example .env
   ```

   At minimum the app needs the public Firebase web config. Server routes also need Firebase Admin credentials. Everything else is optional or feature gated.

4. **Start the dev server**:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` for the marketing site and `http://localhost:3000/dashboard` for the app. Host routing is skipped on localhost, so both work on one origin. Restart the dev server after editing `.env` or `nuxt.config.ts`.

5. **Or work fully offline** against the Firebase emulators (no real project needed):

   ```bash
   npm run dev:emulators
   ```

6. **Try the app without an account** at `http://localhost:3000/demo`.

7. **Install Playwright browsers** before the first end to end run:

   ```bash
   npx playwright install chromium
   ```

---

## Environment variables

The full, commented list is in [`.env.example`](.env.example). Copy it to `.env` and fill in your own values. This section lists names and purposes only. Never commit real values, and never paste keys into issues, docs or chat.

`NUXT_PUBLIC_*` variables are bundled into the client and are visible to anyone who loads the app. Everything else is server only.

### Firebase (client)

| Name                                       | Purpose                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `NUXT_PUBLIC_FIREBASE_API_KEY`             | Firebase web config                                                                     |
| `NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN`         | Auth domain; set it to the app host to enable the `/__/auth` proxy for redirect sign-in |
| `NUXT_PUBLIC_FIREBASE_PROJECT_ID`          | Firebase project; also enables the `/__/auth` and `/__/firebase` proxies                |
| `NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET`      | Firebase Storage bucket                                                                 |
| `NUXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase web config                                                                     |
| `NUXT_PUBLIC_FIREBASE_APP_ID`              | Firebase web config                                                                     |
| `NUXT_PUBLIC_FIREBASE_MEASUREMENT_ID`      | Firebase Analytics                                                                      |
| `NUXT_PUBLIC_FIREBASE_EMULATORS`           | `1` to use local emulators (set by `dev:emulators`; refused on Vercel)                  |

### Firebase Admin (server)

| Name                                | Purpose                                                  |
| ----------------------------------- | -------------------------------------------------------- |
| `FIREBASE_SERVICE_ACCOUNT_PATH`     | Local path to a service account file (local development) |
| `FIREBASE_SERVICE_ACCOUNT_JSON`     | The service account as one line of JSON (Vercel)         |
| `FIREBASE_SERVICE_ACCOUNT_JSON_B64` | The same, base64 encoded                                 |

### Hosts and native

| Name                          | Purpose                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `NUXT_PUBLIC_APP_HOST`        | App hostname for host routing                                                         |
| `NUXT_PUBLIC_APP_ORIGIN`      | App origin used when sending visitors from www to the app; also used by native builds |
| `NUXT_PUBLIC_MARKETING_HOSTS` | Extra comma separated hosts treated as marketing hosts                                |
| `NUXT_PUBLIC_API_BASE`        | Hosted API base for static or native builds                                           |
| `NUXT_SPA`                    | `1` for a client-only build (set by the `cap:*` scripts)                              |

### Sign-in and uploads

| Name                                   | Purpose                                      |
| -------------------------------------- | -------------------------------------------- |
| `NUXT_PUBLIC_GOOGLE_WEB_CLIENT_ID`     | Google sign-in (web OAuth client)            |
| `NUXT_PUBLIC_GOOGLE_IOS_CLIENT_ID`     | Google sign-in on iOS                        |
| `NUXT_PUBLIC_CLOUDINARY_CLOUD_NAME`    | Optional Cloudinary account for logo uploads |
| `NUXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | Unsigned Cloudinary upload preset            |

### Paystack billing

| Name                                                                                                                                                                 | Purpose                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `NUXT_PUBLIC_PAYSTACK_PUBLIC_KEY`                                                                                                                                    | Paystack public key (client)                                    |
| `PAYSTACK_SECRET_KEY`                                                                                                                                                | Paystack secret key (server)                                    |
| `PAYSTACK_PLAN_MICRO_AMOUNT`, `PAYSTACK_PLAN_MEDIUM_AMOUNT`, `PAYSTACK_PLAN_ENTERPRISE_AMOUNT`                                                                       | Monthly plan amounts in kobo                                    |
| `PAYSTACK_PLAN_MEDIUM_AMOUNT_QUARTERLY`, `PAYSTACK_PLAN_MEDIUM_AMOUNT_YEARLY`, `PAYSTACK_PLAN_ENTERPRISE_AMOUNT_QUARTERLY`, `PAYSTACK_PLAN_ENTERPRISE_AMOUNT_YEARLY` | Optional quarterly and yearly overrides in kobo                 |
| `PAYSTACK_PLAN_CODE_MEDIUM_MONTHLY`, `..._QUARTERLY`, `..._YEARLY`                                                                                                   | Paystack plan codes for Medium                                  |
| `PAYSTACK_PLAN_CODE_ENTERPRISE_MONTHLY`, `..._QUARTERLY`, `..._YEARLY`                                                                                               | Paystack plan codes for Enterprise                              |
| `PAYSTACK_LEGACY_PLANS`                                                                                                                                              | Old plan codes that keep renewing at their old price            |
| `PAYSTACK_ADDON_STORE_AMOUNT`, `PAYSTACK_ADDON_STAFF_AMOUNT`                                                                                                         | Add-on amounts in kobo (defaults match `types/subscription.ts`) |
| `PAYSTACK_PLAN_CODE_ADDON_STORE`, `PAYSTACK_PLAN_CODE_ADDON_STAFF`                                                                                                   | Paystack plan codes for add-ons                                 |
| `NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER`                                                                                                                                | Local or staging QA only: plan switcher without Paystack        |

### Payment links and Payments V2

| Name                                | Purpose                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `LEGACY_PAYMENT_LINKS_ENABLED`      | `1` keeps the legacy payment link routes on                              |
| `PAYMENTS_V2_ENABLED`               | Server switch for Payments V2                                            |
| `NUXT_PUBLIC_PAYMENTS_V2`           | Shows the Payments V2 screens                                            |
| `PAYMENTS_V2_ALLOW_LIVE`            | Allows live Paystack keys for V2 (also needs the decisions doc approved) |
| `PAYMENTS_V2_LINK_PLANS`            | Which plans may create payment links                                     |
| `PAYMENT_LINK_PLATFORM_FEE_PERCENT` | Platform fee kept on each payment link sale                              |
| `PAYMENTS_IP_HASH_SALT`             | Salt for hashing payer IPs (checkout refuses without it)                 |
| `PAYSTACK_WEBHOOK_IPS`              | Optional allow list for webhook source IPs                               |
| `PAYMENTS_ALERT_EMAIL`              | Ops inbox for payments alerts                                            |
| `CRON_SECRET`                       | Bearer secret for the Vercel cron routes                                 |

### Email, WhatsApp, AI, observability

| Name                                                                                          | Purpose                                                                                                                        |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `RESEND_API_KEY`                                                                              | Resend key for receipts, staff invites and alerts                                                                              |
| `RESEND_FROM_EMAIL`                                                                           | Sender address                                                                                                                 |
| `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `WHATSAPP_CLOUD_API_VERSION` | Optional WhatsApp Cloud API; without them the app uses the share sheet                                                         |
| `NUXT_PUBLIC_SENTRY_DSN`, `NUXT_PUBLIC_SENTRY_DEV`                                            | Optional Sentry error reporting                                                                                                |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`                                                        | Redis for distributed rate limits; the Upstash names are read too. Required in production for payment, payout and trade routes |

### Feature flags and demo

| Name                                     | Purpose                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `NUXT_PUBLIC_TRADE`                      | `1` turns on trade partners (`/api/trade` answers 404 otherwise)                          |
| `LOYALTY_ENABLED`, `NUXT_PUBLIC_LOYALTY` | Server and client switches for customer rewards                                           |
| `DEMO_LEADS_NOTIFY_EMAIL`                | Where walkthrough requests are emailed                                                    |
| `NUXT_PUBLIC_BOOKING_URL`                | Optional calendar link offered after a walkthrough request                                |
| `NUXT_PUBLIC_SALES_WHATSAPP`             | Sales WhatsApp number shown on the site                                                   |
| `STORVV_TEAM_EMAILS`                     | Team accounts allowed to open demo insights                                               |
| `NUXT_PUBLIC_DEMO_ACCESS_KEY`            | Listed in `.env.example`; the current demo code does not read it, and both demos are open |
| `NUXT_DEVTOOLS`                          | `true` turns on Nuxt DevTools in development                                              |

### Test only

| Name                                  | Purpose                                                    |
| ------------------------------------- | ---------------------------------------------------------- |
| `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD` | A dedicated test account for authenticated Playwright runs |
| `PLAYWRIGHT_TEST_BASE_URL`            | Run Playwright against another URL                         |
| `SKIP_FIREBASE_RULES`                 | `1` skips `test:rules` when Java is missing                |
| `LINT_BASE`                           | Base branch for `npm run lint` (default `main`)            |

---

## Testing

| Command                    | Runner                       | Covers                                                                                         |
| -------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run test:unit`        | Vitest (happy-dom)           | `tests/unit/` (helpers, composables, components) and `tests/server/` (server routes and utils) |
| `npm run test:integration` | Vitest                       | `tests/integration/` (modules with injectable mocks)                                           |
| `npm run test:rules`       | Vitest in Firebase emulators | `tests/rules/` and `tests/emulator/`; needs Java 21                                            |
| `npm run test:e2e`         | Playwright                   | Root `tests/*.spec.ts`                                                                         |

Notes:

- Vitest specs must live under `tests/unit`, `tests/server`, `tests/integration`, `tests/rules` or `tests/emulator`. Playwright ignores those folders and only runs the root `tests/*.spec.ts` files.
- Playwright starts its own dev server on port 3001 (`npx nuxt prepare && npm run dev -- --port 3001`) and never reuses an existing one. Projects: `chromium`, `firefox`, `webkit`, `setup` and `authenticated`.
- Run one project and file, as CI does:

  ```bash
  npm run test:e2e -- --project=chromium tests/landing-page.spec.ts
  ```

- **Authenticated end to end tests**: put the credentials of a dedicated test account in `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD`, then run the `setup` project once to save a session to `tests/.auth/user.json` (gitignored). Never use a real customer account. Without credentials, dashboard specs skip the steps that need a login.

  ```bash
  npm run test:e2e -- --project=authenticated
  ```

- **CI** (`.github/workflows/ci.yml`, on pushes to `main` and every pull request, Node 22):
  1. Format check, unit tests, integration tests.
  2. Playwright landing page smoke test in Chromium.
  3. Firestore rules tests with Java 21.

See also `tests/README.md`.

---

## Lint, format and type checks

- **Prettier** (`.prettierrc`): no semicolons, single quotes, 2 spaces, 100 character lines, ES5 trailing commas, LF line endings. Run `npm run format` to fix and `npm run format:check` to check. CI fails on unformatted files.
- **ESLint** (`eslint.config.mjs`): recommended JS, `typescript-eslint` and `eslint-plugin-vue` essentials. The codebase predates ESLint, so `npm run lint` checks only files changed against `main` plus uncommitted files, with zero warnings allowed. Set `LINT_BASE` to compare against another branch. `npm run lint:all` checks everything and is not expected to pass yet.
- **Types**: there is no dedicated type check script. `tsconfig.json` references the configs Nuxt generates in `.nuxt/` (created by `npm run postinstall`), so editors pick up types from there, and `npm run build` compiles the project.

---

## Marketing helper scripts

These scripts use Playwright's Chromium (`npx playwright install chromium`).

### App screenshots

```bash
npm run build && npm run marketing:screenshots
```

`scripts/capture-marketing-screenshots.mjs` opens the full interactive demo (no sign-in), captures each screen at 1440 by 900 at 2x and saves WebP files to `public/marketing/app/`. Pass screen names to capture only some, for example `npm run marketing:screenshots -- tradeins`. Set `MARKETING_SCREENSHOT_BASE_URL` to use a server that is already running. After capturing, bump `APP_SHOT_VERSION` in `utils/marketing-shots.ts` so browsers fetch the new images.

### Share image

```bash
node scripts/render-share-image.mjs
```

Renders the 1200 by 630 link preview image to `public/og/storvv-share.png`. If you change it, update the version query on the image URL in `utils/marketing-seo.ts` so link previews refresh.

### Stock list template

```bash
node scripts/render-stock-template.mjs
```

Writes `public/guides/phone-shop-stock-template.xlsx`, the free template offered in the guides. Its columns match what the Excel import recognises (`utils/inventory-template-from-excel.ts`).

### Guide videos

```bash
node scripts/video/record.mjs 03-quick-sale
```

```bash
node scripts/video/record.mjs all
```

`scripts/video/record.mjs` drives the demo in Chromium from the step scripts in `scripts/video/videos/` (getting started, categories, products, sales, customers, trade-ins, returns, leads, team, branches, transfers, reseller loans, settings), narrates each step, and joins video, voice and captions with ffmpeg. Output goes to `scripts/video/out/`. Needs the dev server running, ffmpeg and the macOS `say` command. Options (`VOICE`, `RATE`, `BASE_URL`, `NO_CAPTIONS`, `TTS`) are documented in `scripts/video/recorder.mjs`.

### Icon previews

```bash
node scripts/icons/preview.mjs glyphs
```

Renders a contact sheet comparing a Storvv icon set with the Lucide icons it replaces, to `scripts/icons/out/`.

---

## Maintenance scripts

`scripts/billing/`, `scripts/data/`, `scripts/payments/` and `scripts/security/` hold one off reports, backfills and checks that run against a real Firebase project with Admin credentials (for example rules drift, audit chain verification, trial backfill). Each file documents its usage at the top. Most are read only or dry run by default; the ones that write need an explicit flag. Read the script before running it, run it only with access you are authorised to use, and never paste its output (which can include account data) into issues or chat.

---

## Deployment

What the repo shows:

- **Web on Vercel**: the repo builds with `npm run build`. When `VERCEL` is set, Nitro uses the Vercel preset so `/api/*` routes become serverless functions. Set the environment variables from `.env.example` in the Vercel project, with Firebase Admin credentials given as `FIREBASE_SERVICE_ACCOUNT_JSON` (or the base64 variant). `.vercelignore` trims the upload.
- **One deployment, two hosts**: point both `www` and `app` at the same deployment; `middleware/00-subdomain.global.ts` splits them.
- **Crons and headers**: `vercel.json` defines the daily cron jobs and security headers (`nosniff`, frame denial, referrer policy, and a report only Content Security Policy).
- **Firebase rules**: run `npm run test:rules` first, then deploy `firestore.rules` and `storage.rules` with the Firebase CLI, as described in `DEPLOYMENT.md`. `scripts/security/rules-drift-report.mjs` compares the deployed ruleset with your checkout.
- **Native apps**: `npm run cap:build:ios` or `npm run cap:build:android` with the API base set, then archive from Xcode or Android Studio.
- **Before a release**: `npm run format:check`, `npm run test:unit`, `npm run test:integration`, `npm run test:rules` and the landing smoke test.

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for the step by step version.

---

## Contributing

- **Branches**: work on a feature branch and merge into `main`. CI runs on every pull request and every push to `main`.
- **Before you push**: run `npm run format`, `npm run lint`, `npm run test:unit` and `npm run test:integration`. Run `npm run test:rules` whenever you touch `firestore.rules`, `storage.rules` or server code that writes to Firestore.
- **Plans**: change plans, limits or features only in `types/subscription.ts`, then update `firestore.rules` to match and run the rules tests.
- **Marketing pages**: register new pages in `MARKETING_PAGE_PATHS` (`utils/marketing-paths.ts`). Browser-only app routes go in `CLIENT_ONLY_ROUTE_PATTERNS`.
- **Logic placement**: keep pure logic in `utils/` with a unit test, server logic in `server/utils/`, and keep route handlers in `server/api/` thin.
- **Tests**: Vitest specs go under `tests/unit`, `tests/server`, `tests/integration`, `tests/rules` or `tests/emulator`. Playwright specs go at the root of `tests/`.
- **Feature flags**: risky features (Payments V2, trade, loyalty) ship behind a server flag and a matching `NUXT_PUBLIC_*` flag. The server flag is the one that decides.
- **Secrets**: never commit `.env` files, service account files, API keys or customer data. `.gitignore` covers `.env` and `.env.*` except `.env.example`. Add new variables to `.env.example` with an empty value and a comment.
- **Copy**: user facing text is plain and short, written for shop owners.

---

## Further documentation

- [`DEPLOYMENT.md`](DEPLOYMENT.md): deployment steps
- [`tests/README.md`](tests/README.md): test layout
- [`docs/ios-capacitor.md`](docs/ios-capacitor.md): iOS builds
- [`docs/SUBSCRIPTION_FEATURES.md`](docs/SUBSCRIPTION_FEATURES.md): plan features
- [`docs/STORVV_PRODUCT_STATE.md`](docs/STORVV_PRODUCT_STATE.md): product state
- [`docs/HOW_STORVV_WORKS.md`](docs/HOW_STORVV_WORKS.md), [`docs/STORVV_USER_GUIDE.md`](docs/STORVV_USER_GUIDE.md): how the product works
- [`docs/payments/`](docs/payments/): Payments V2 decisions, rollback, threat model and privacy notes
- [`docs/STORAGE_SETUP.md`](docs/STORAGE_SETUP.md), [`docs/FIREBASE_AUTH_EMAILS.md`](docs/FIREBASE_AUTH_EMAILS.md): Firebase setup
- [`docs/security-key-rotation.md`](docs/security-key-rotation.md): rotating keys
