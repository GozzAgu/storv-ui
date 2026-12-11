# Sales summaries

The app no longer streams every sale a shop has ever made. It keeps recent sales live and reads
anything older from small daily and monthly summaries the server keeps.

## What is stored

`users/{owner}/stores/{store}/salesRollups/`

| Doc              | Holds                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day_YYYY-MM-DD` | One day's totals: receipts, completed revenue, sold / collected / owed, refunds, units, takings by payment method, products sold, customers (hashed) |
| `month_YYYY-MM`  | The same for a month (best 300 products)                                                                                                             |
| `meta`           | Version, `ready`, the change watermark, `pendingDays`, `dirtyDays`, rebuild cursor                                                                   |

Days follow the sale's `date` (it can be backdated) in the shop's time zone, `Africa/Lagos`
(`SALES_TIME_ZONE` in `utils/sales-rollups.ts`). Customers' emails and phones are stored only as
hashes. Only the server writes; the Firestore rule lets anyone who can read the store's receipts
read them.

## How they stay up to date

`POST /api/sales/rollups/refresh` (`server/utils/sales/rollups.ts`) runs when the Overview loads.
Nothing that writes a sale has to call it:

- Every receipt write sets `createdAt` or `updatedAt`, so a refresh reads only receipts changed
  since its last run (with 5 minutes of overlap) and notes their days.
- Deleted receipts can't be found that way, so the delete route adds their day to `dirtyDays` in
  the same transaction. **Any new code that deletes a receipt must call `markSalesDaysDirty`.**
- Days inside the last 30 are left in `pendingDays`: the app reads those from live sales anyway.
  Once a day is older it is summarised once, along with its month.

## Backfill

There is no script to run. The first refresh for a store finds no `meta` (or an old `version`)
and builds every month from the first sale onwards, about 20 seconds per request; the app calls
again until `ready` is true and meanwhile loads every sale, as it did before. To rebuild all
stores after changing the rules, bump `SALES_ROLLUP_VERSION`.

Deploy the rules and indexes with the code:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

## What the app loads

`fetchReceipts({ scope })` in `stores/receipts.ts`:

- `recent` (default): sales recorded in the last 40 days, plus every sale with a balance owed.
- `year`: the last 13 months (Reports).
- `all`: everything. Used by Sales, Customers, an item's history, search, the storefront page,
  your profile's totals and data export, which still list or search old sales.

The Overview's all-time, this-month, 12-week, 12-month, top products and repeat-customer figures
come from `useSalesHistory`, which joins stored summaries with the last 35 days of live sales.
The demo builds the same summaries on the device.

## Not done yet

- One time zone for every shop.
- Sales, Customers and search still load the whole history; they need server-side paging next.
