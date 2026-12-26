# Subscription plan features

Feature partition for **Storvv Micro**, **Storvv Medium**, and **Storvv Enterprise**.

This document is the source of truth for **marketing**, **Help center**, and **`types/subscription.ts`**. When you change a plan gate in code, update this file and `SUBSCRIPTION_FEATURE_SUMMARY` together.

---

## Plan strategy (why tiers are split this way)

| Plan           | Who it's for                    | Captivation goal                                                            |
| -------------- | ------------------------------- | --------------------------------------------------------------------------- |
| **Micro**      | Single store, solo or tiny team | Complete daily ops without paywalls on core selling                         |
| **Medium**     | One busy shop with a real team  | Visibility (analytics), accountability (activity logs), scale (staff/depts) |
| **Enterprise** | More than one branch            | Central control across branches (transfers, reports, template copy)         |

**Principle:** Micro must feel **complete for one store**. Paid tiers unlock **scale, insight, and multi-location** - not receipts or inventory basics.

---

## Feature matrix

| Feature                           |   Micro    |   Medium   | Enterprise  |
| --------------------------------- | :--------: | :--------: | :---------: |
| **Stores**                        |     1      |    1 \*    | 3 + extras  |
| **Departments per store**         |     1      |     10     |  Unlimited  |
| **Staff per store**               |     2      |     5      | 10 + extras |
| Dashboard                         |     ✓      |     ✓      |      ✓      |
| Inventory & categories            |     ✓      |     ✓      |      ✓      |
| Subcategories (one level)         |     ✓      |     ✓      |      ✓      |
| Receipts, returns, customers      |     ✓      |     ✓      |      ✓      |
| Quick Sale & Create New Sale      |     ✓      |     ✓      |      ✓      |
| Notifications                     |     ✓      |     ✓      |      ✓      |
| Settings & profile                |     ✓      |     ✓      |      ✓      |
| Departments (nav & management)    |     ✓      |     ✓      |      ✓      |
| Help center                       |     ✓      |     ✓      |      ✓      |
| Web dashboard & iOS app           |     ✓      |     ✓      |      ✓      |
| **Payment links** (not launched)  |     -      |     -      |      -      |
| Price list, Shop rules            |     ✓      |     ✓      |      ✓      |
| Cash-up, Stocktake, Debtors       |     -      |     ✓      |      ✓      |
| WhatsApp receipts                 | 10 / month | 50 / month |  Unlimited  |
| Analytics & reports               |     -      |     ✓      |      ✓      |
| Activity logs                     |     -      |     ✓      |      ✓      |
| **Sales leads**                   |     -      |     ✓      |      ✓      |
| Customer balance / credit ledger  |     -      |     ✓      |      ✓      |
| Duplicate category (same branch)  |     -      |     ✓      |      ✓      |
| Hold customer returns, write-offs |     ✓      |     ✓      |      ✓      |
| Stock out log                     |  30 days   |    Full    |    Full     |
| Supplier returns                  |     -      |     ✓      |      ✓      |
| Restore a deleted product         |     -      |     ✓      |      ✓      |
| Multi-store sync & transfers      |     -      |    - \*    |      ✓      |
| Copy from branch (templates)      |     -      |     -      |      ✓      |
| Stock loans (Stock lent out)      |     -      |     ✓      |      ✓      |
| Priority support                  |     -      |     -      |      ✓      |

\* **First Medium terms.** Medium used to include two stores and transfers. Customers who were
on it then keep both while they stay on Medium. The billing server stamps `planTerms: 2` on the
owner doc when someone starts on Medium; a Medium account without it is on the first terms
(`resolvePlanTerms`, and `ownerStoreRank` in `firestore.rules`). Leaving Medium
(canceling, or moving to Enterprise) and coming back starts today's Medium.

**Solo menu:** hides Team, Shop rules, Cash-up, Activity log, Branches, Transfers and Payment links
whatever the plan; the owner can switch them on in Settings.

**Role-based (all plans):** Customer buybacks are **super admin only**, not plan-gated.

---

## Storvv Micro

**Aimed at:** Single store, solo or very small team.

### Included

- **1 store**, **1 department**, **up to 2 staff**
- **Dashboard** - overview, inventory health, quick stats
- **Inventory** - categories, optional subcategories, serial or bulk modes
- **Sales** - Create New Sale, Quick Sale, receipts, returns, customers
- **Price list** - a shareable image or PDF of what is in stock
- **Shop rules** - rules staff confirm they have read
- **Notifications** - in-app alerts
- **Settings & profile** - account, theme, security, 2FA
- **Help center**
- **Web + iOS** - same account on browser and native app
- **WhatsApp** - share receipts (**10 sends per calendar month**)

### Not included (upgrade triggers)

- Analytics & PDF/Excel exports
- Activity logs
- Sales leads
- Customer balance / credit ledger
- Duplicate category within a branch
- Multi-store sync, copy-from-branch, stock loans

---

## Storvv Medium

**Aimed at:** One busy shop - a team, managers, and reporting.

Includes **everything in Micro**, plus:

| Area                   | What's included                                        |
| ---------------------- | ------------------------------------------------------ |
| **Stores**             | **1** (2 on the first Medium terms)                    |
| **Departments**        | Up to **10** per store                                 |
| **Staff**              | Up to **5** per store                                  |
| **Analytics**          | Feature insights, charts, peak hours, PDF/Excel export |
| **Activity logs**      | Who changed what, dated audit trail                    |
| **Sales leads**        | Enquiry pipeline with convert-to-sale                  |
| **Customer balance**   | Credit ledger & payment reminders tied to balance      |
| **WhatsApp**           | 50 receipt shares & payment nudges a month             |
| **Supplier returns**   | Log faulty stock and track each claim to settlement    |
| **Stock out log**      | Full history and restoring deleted products            |
| **Stock loans**        | Lend stock to other sellers until sold or returned     |
| **Duplicate category** | Clone folder templates **within the same branch**      |

### Not included

- More than one store, transfers and branch reports
- Copy category templates **from another branch**
- Priority support

---

## Storvv Enterprise

**Aimed at:** More than one branch.

Includes **everything in Medium**, plus:

| Area                 | What's included                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Stores**           | Up to **3**, more as paid extras                                                                                  |
| **Departments**      | **Unlimited** per store                                                                                           |
| **Staff**            | Up to **10** per store, more as paid seats                                                                        |
| **Copy from branch** | Copy selected **category templates** from one branch to another (names, fields, serial mode - not live stock qty) |
| **Transfers**        | Stock transfers between branches, branch reports                                                                  |
| **Support**          | Priority support                                                                                                  |

---

## Features on all plans (never paywall)

These build trust and word-of-mouth; keep them on every tier:

- Create receipts, returns, and customers
- Full inventory for the active branch (within store/dept/staff caps)
- Quick Sale and Create New Sale
- Email receipt delivery (where configured)
- Dark mode, web + mobile (Capacitor) apps
- Security: sign-in, password change, 2FA (profile)
- Help center and onboarding tour

---

## Plan-specific gates (implementation notes)

| User action                         | Minimum plan | Code / UI                                             |
| ----------------------------------- | ------------ | ----------------------------------------------------- |
| Open Analytics                      | Medium       | `canUse('analytics')`, route guard                    |
| View Activity logs                  | Medium       | `canUse('activity_logs')`                             |
| Open Sales leads                    | Medium       | `canUse('sales_leads')`                               |
| Add 2nd+ department (beyond cap)    | Medium       | `canAddDepartment()`, `maxDepartmentsPerStore`        |
| Customer balance screens            | Medium       | `canUse('customer_balance')`                          |
| Duplicate category                  | Medium       | `canDuplicateByPlan` in inventory pages               |
| WhatsApp beyond cap                 | Medium       | `maxWhatsAppMessagesPerMonth` in limits               |
| Multi-Store Sync (transfers)        | Enterprise   | `canUse('multi_store_sync')`, rules, server           |
| Log a supplier return               | Medium       | `canUse('supplier_returns')`, server                  |
| Full stock out log, restore deleted | Medium       | `canUse('stock_out_history')`, server (restore)       |
| Copy from branch                    | Enterprise   | `canCopyFolderTemplatesFromBranchByPlan`, super admin |
| Stock loans                         | Medium       | `canUse('seller_loans')`, rules, server               |
| Add a 2nd store                     | Enterprise   | `getEligibleStoresForPlan`, store creation            |
| Payment links                       | Not launched | `paymentsV2Enabled`                                   |

---

## Upgrade moments (recommended UX)

Show upgrade prompts when users **hit a limit**, not at random:

| Moment                   | Suggested message                                       |
| ------------------------ | ------------------------------------------------------- |
| Analytics nav (Micro)    | "See revenue trends and busiest hours on Medium"        |
| Sales leads nav (Micro)  | "Track enquiries before they become receipts on Medium" |
| 3rd staff invite (Micro) | "Medium supports up to 5 staff"                         |
| 2nd store creation       | "Add branches on Enterprise"                            |
| WhatsApp cap (Micro)     | "Unlimited WhatsApp receipts on Medium"                 |
| Copy from branch         | "Enterprise: copy category templates across branches"   |
| Stock loans nav          | "Medium: track stock lent to other sellers"             |

---

## Implementation

- **Feature flags:** `types/subscription.ts` - `FEATURES_BY_PLAN`, `LIMITS_BY_PLAN`, `SUBSCRIPTION_FEATURE_SUMMARY`, `SUBSCRIPTION_PLAN_NOT_INCLUDED`
- **Usage:** `useSubscriptionFeatures()` - `canUse(feature)`, `limits`, `featureSummary`
- **Billing:** Paystack **Subscriptions** (auto-renew). Checkout passes a Paystack plan code (`PLN_xxx`) per tier and billing cycle (monthly, quarterly, yearly). Renewals are applied via the Paystack webhook (`charge.success`); failed renewals set `subscriptionStatus: past_due`; `subscription.disable` stops auto-renew. Super admins can **change plan** (including Enterprise → Medium) via Paystack checkout, or **Cancel auto-renew** (keeps plan until `subscriptionCurrentPeriodEnd`, then reverts to Micro).
- **Env:** `PAYSTACK_PLAN_CODE_MEDIUM_MONTHLY`, `_QUARTERLY`, `_YEARLY`, and the same for Enterprise. Amount env vars must match the Paystack plan amounts. See `.env.example`.
- **QA:** Demo Settings shows a plan switcher (Micro/Medium/Enterprise) without Paystack. Local/staging can still use `POST /api/dev/set-subscription` when `NODE_ENV=development` or `NUXT_PUBLIC_ALLOW_DEV_PLAN_SWITCHER=1` (never in production).
- **Nav:** Sidebar hides Analytics (Micro), Activity logs (Micro), Sales leads (Micro), Stock loans (Micro), Multi-Store Sync (Micro & Medium)
- **Firestore rules:** `firestore.rules` - `planAtLeastMedium()` / `planIsEnterprise()` on sales leads, customer accounts, activity logs, stock loans, and multi-store sync collections
- **Duplicate category:** Medium+ via plan check in `inventory/index.vue` and `inventory/[id].vue` (not a separate feature flag)
- **Copy from branch:** Enterprise only in inventory pages

Billing uses **Paystack** (NGN). Amounts: `server/utils/paystack-validation.ts`.

**Returns after a downgrade:** every plan records every removal. Logging a _new_ supplier return
needs Medium, but returns already open can still be sent, settled and restocked on any plan, so a
downgrade never strands money a supplier owes.
