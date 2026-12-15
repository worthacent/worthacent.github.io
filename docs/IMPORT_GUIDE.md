# Importing stores, coupons, deals and categories

Written for the WorthACent owner and editors. The import tool adds real records in bulk from a CSV or JSON file, checks every row first, and writes nothing unless the whole file is valid and you confirm the database.

## What it never imports

- Reviews, ratings, verification records, shopper votes and statistics. These come only from real shoppers and real checks. Files that contain them are refused.
- Coupon verification status. Every imported coupon starts as **Not verified yet**. It becomes "Verified" only when a verification record is added.
- Deal discount percentages. The tool computes them from `price_original` and `price_sale`, rounded down. A file cannot claim a bigger discount than its prices show.
- Images from hosts that have not been approved. The list of approved hosts (`src/config/images.ts`) is empty today, so leave `logo_url` and `image_url` empty. Stores then show their initials. Deals without an image do not appear in **Today's Hottest Picks**, but they still appear in **Latest Deals**.

## Templates

Blank templates are in `data/templates/`:

| File | Use |
|---|---|
| `categories.csv` | categories and subcategories |
| `stores.csv` | merchants |
| `coupons.csv` | coupons and code-free offers |
| `deals.csv` | product deals |
| `import-template.json` | all four in one JSON file (one empty record each) |

Save CSV files as **UTF-8** (in Excel: *CSV UTF-8 (Comma delimited)*). The first row must contain the column names. Column order does not matter, and any column that is not required can be left out. A cell that contains commas, quotes or line breaks must be quoted. Excel does this for you.

## Order

Records can only point at records that exist, so import in this order:

1. categories
2. stores
3. coupons
4. deals

A JSON file that holds several types is always applied in that order, so a coupon in the file can use a store that is created by the same file.

## Commands

Run these from the project folder. They use the database in `.env.local`. The tool prints the database name but never the connection string.

```powershell
# 1. Dry run: checks everything and writes nothing
npm.cmd run data:import -- --file data/my-stores.csv --type stores

# 2. Write, after a clean dry run. --confirm must be the database name the tool printed
npm.cmd run data:import -- --file data/my-stores.csv --type stores --apply --confirm <database name>

# A JSON file with several types (no --type)
npm.cmd run data:import -- --file data/bundle.json

# Change existing records (matched by slug, or by offer_id for coupons)
npm.cmd run data:import -- --file data/my-stores.csv --type stores --update

# Save a JSON report of the run
npm.cmd run data:import -- --file data/my-stores.csv --type stores --report import-report.json
```

The tool refuses to write if:

- any row has an error
- `--confirm` does not match the database name
- `--confirm` is missing outside an interactive terminal (in a terminal you can type the name when asked)

The homepage shows imported records within about 5 minutes, because of its cache.

## Safe dry run, step by step

A dry run (no `--apply`) only **reads** the database, to find duplicates and check that the stores and categories you reference exist. It never writes to MongoDB. `--report` writes only a local JSON file.

1. **Copy a template.** Copy one from `data/templates/` to a new file, for example `data/my-stores.csv`. Keep the header row exactly as it is. Columns you do not use stay empty, but do not delete them. For several types in one file, copy `data/templates/import-template.json`.
2. **Fill in genuine data only.** No sample or placeholder stores, coupons or deals. Verification records and reviews cannot be imported, and every imported coupon starts as "Not verified yet".
3. **Save as UTF-8 CSV.** In Excel, use *File → Save As → CSV UTF-8 (Comma delimited)*. Dates need a time zone, for example `2027-01-31T23:59:00-05:00`. Prices are in dollars (`19.99`), and URLs must start with `https://`.
4. **Import in order.** Do categories, then stores, then coupons and deals, because each type can only refer to records that already exist or that are in the same file.
5. **Run the dry run** in PowerShell from the project folder:
   ```powershell
   npm.cmd run data:import -- --file data/my-stores.csv --type stores --report import-report.json
   ```
   The first lines show the database name (never the connection string) and `Mode: dry run (nothing is written)`. Check that the name is the database you expect.
6. **Read the result.** Each row gets an action: `create`, `update` (only with `--update`), `unchanged` or `skip` (with the reason, for example "already exists"). Errors list the **file line**, the **field** and what is wrong:
   - **Field errors:** a missing required value, a wrong format (date, URL, number), a value not in the allowed list, or an image host that has not been approved.
   - **Duplicates:** inside the file (the same slug, domain or coupon code twice), and against the database (an existing store slug or domain, a category slug under the same parent, a live coupon with the same code for the same store, an existing deal slug).
   - **Relationships:** a coupon or deal whose store does not exist, or a store whose category does not exist.
   - **Unknown columns:** usually a typo in the header.
7. **Fix the file and run the dry run again** until it ends with `✔ Valid. Dry run only: nothing was written.` The tool refuses `--apply` while any error remains.
8. **Stop here** until the owner approves applying. Applying is a separate step (`--apply --confirm <database name>`, see Commands), and nothing should be imported without that approval.

## Dry run for the researched merchants

The files in `data/research/` hold 33 categories and 19 merchants, all with status `draft`, prepared from `docs/MERCHANT_AFFILIATE_RESEARCH.md`. **Use the JSON file.** It holds categories and stores together, and the tool always processes categories before stores in one run, so one dry run checks everything. With the CSV files, the stores dry run reports "category not found" until the categories have actually been applied, because a dry run never writes them.

In **Windows PowerShell**, from the project folder:

```powershell
cd D:\worthacent

# Dry run: reads the database named in .env.local, writes nothing
npm.cmd run data:import -- --file data/research/merchant-candidates-import.json --report "$env:TEMP\worthacent-dry-run.json"
```

What to expect:
- The output starts with the database name and `Mode: dry run (nothing is written)`. Check that the name is the database you intend to use.
- On an empty database, every row shows `create`: 33 categories and 19 stores.
- A row shows `skip` with "already exists" if that slug or domain is already in the database.
- The last line should be `✔ Valid. Dry run only: nothing was written.`
- The full report is saved outside the project, in `%TEMP%\worthacent-dry-run.json`. Open it with `notepad "$env:TEMP\worthacent-dry-run.json"`.

Using the two CSV files instead (categories first):

```powershell
npm.cmd run data:import -- --file data/research/merchant-candidates-categories.csv --type categories
# The stores CSV can only pass its dry run after the categories have been APPLIED:
npm.cmd run data:import -- --file data/research/merchant-candidates-stores.csv --type stores
```

**Do not add `--apply`** until the owner has reviewed the dry-run results and approved the import. Applying later is one command:
`npm.cmd run data:import -- --file data/research/merchant-candidates-import.json --apply --confirm <database name>`

Because every record is `draft`, an applied import changes nothing public.

## Publishing the researched merchants (after the import is approved and applied)

Publishing is a second, separate step. `data/research/merchant-candidates-publish.json` holds the same 33 categories and 19 stores with only four fields (name, slug, website and `status: published`), so `--update` changes **only the status**. Descriptions and category links stay as imported. Remove any row you do not want to publish yet before running it.

**Run it only after the draft import has been applied.** If its dry run shows `create` for any row, stop: that record is not in the database yet, and publishing it would create it without its description or categories.

```powershell
cd D:\worthacent

# 1. Dry run: every row should show "update" with the change "status"
npm.cmd run data:import -- --file data/research/merchant-candidates-publish.json --update --report "$env:TEMP\worthacent-publish-dry-run.json"

# 2. Publish, after reviewing the dry run. --confirm must be the database name the tool printed
npm.cmd run data:import -- --file data/research/merchant-candidates-publish.json --update --apply --confirm <database name>
```

What appears once published (D-058):
- **Homepage category tabs:** a category with at least **2** published stores shows a tab (default setting, D-059; change it with `npm.cmd run data:home-settings`). Stores without offers show their factual profile card: name, website and description, never counts. Production shows merchant initials, not logos. With this file, 7 tabs qualify: Sportswear & Shoes (5), Electronics (8), Beauty (3), Home & Furniture (3), Home Improvement (2), Department Stores (2) and Pet Supplies (2). Marketplaces and Office Supplies have one store each and stay hidden.
- **Sections that need offers** (best coupons, popular stores, activity, statistics, deals) stay hidden until genuine offers are entered and verified.
- **Menus, search, footer links and A–Z** read published records, but stay hidden until their destination pages exist (Phases 4–6).
- The homepage refreshes within about 5 minutes (cache), with no restart.
- To unpublish, run the same file with `"status": "draft"` and `--update`.

### Expected database changes

Both counts are checked by `tests/integration/real-content.test.ts` on the test database.

| Step | Writes | Does not touch |
|---|---|---|
| 1. Import drafts (`merchant-candidates-import.json --apply`) | **52 records created**: 33 categories (9 main, 24 subcategories) and 19 stores, all `draft`. **52 audit entries** (`actorId: "import-cli"`, `action: "import.create"`). Each new store's statistics computed, all zero. Output: `created 52, updated 0, skipped 0. Audit entries 52. Store stats recomputed: 19.` | Coupons, deals, reviews, verification records, votes, clicks, settings. Nothing becomes public. |
| 2. Publish (`merchant-candidates-publish.json --update --apply`) | **52 records updated**, `status` only (draft → published). **52 audit entries** (`action: "import.update"`, with before and after). Statistics recomputed for the 19 stores (still zero). Output: `created 0, updated 52, skipped 0. Audit entries 52. Store stats recomputed: 19.` | Descriptions, websites, category links, featured flags. No offers are created. |

Running either file again changes nothing: step 1 shows `skip` for every row, and step 2 shows `unchanged`.

### Featured-store candidates (optional, after publishing; D-060)

`data/research/merchant-candidates-featured.json` marks 8 stores as featured on the homepage, in this order: Nike, adidas, Best Buy, Newegg, Walmart, Ulta Beauty, Chewy, Wayfair (`featured_order` 10 to 80). It changes only `featuredOnHome` and `featuredOrder`.

```powershell
npm.cmd run data:import -- --file data/research/merchant-candidates-featured.json --update --report "$env:TEMP\worthacent-featured-dry-run.json"
npm.cmd run data:import -- --file data/research/merchant-candidates-featured.json --update --apply --confirm <database name>
```

- **Run it only after the publish step.** Its rows carry `status: published`. If the dry run lists `status` among the changes, the stores are still drafts, and applying it would publish them: stop.
- **Expected after publishing:** 8 rows `update (featuredOnHome, featuredOrder)`, 8 updated records and 8 audit entries. Checked on the test database.
- **What it changes on the site:** nothing visible until genuine offers exist, because the homepage features only stores with live offers. Once store pages exist, the footer's "Popular stores" lists the first 5 (Nike, adidas, Best Buy, Newegg, Walmart).
- **What it does not imply:** no "featured" badge is shown, and featured status implies no affiliate partnership or verification.


### Checking the imported records before publishing

After step 1, before step 2:

1. **Run the publish dry run** (step 2's first command). It must list exactly 33 categories and 19 stores, each `update` with `(status)`. Any `create`, `skip` or error means stop.
2. **Run the import dry run again** (step 1's first command). Every row should now show `skip` with "already exists".
3. **In MongoDB Atlas, Data Explorer, in the database the tool printed:**
   - `stores` with filter `{ status: "draft" }`: 19 documents. Open a few and compare `name`, `websiteUrl`, `domain` and `description` with the table in the Phase 3 report. `logoUrl` must be absent, because production shows initials.
   - `categories` with filter `{ status: "draft" }`: 33 documents. Subcategories have a `parentId`; the 9 main categories do not.
   - `audit_logs` with filter `{ actorId: "import-cli" }`: 52 documents.
   - `coupons`, `deals` and `coupon_verifications`: no new documents.
4. **Homepage settings:** `npm.cmd run data:home-settings` prints the settings in use. Without a saved document it prints the defaults, including `categoryStores: 2`.
5. **Compare with the preview.** `http://localhost:3001/dev/home/reference/?logos=initials` shows the same merchants, under the same rules, as production will once published.
6. **The live homepage does not change after step 1,** because drafts are never shown. Check `http://localhost:3001/`.


## What the dry run checks

- **Required columns, lengths, formats and allowed values.** Unknown columns are errors, which catches typos such as `expiry_date`.
- **Links.** They must be `https://`, with no user name or password, and on a public host.
- **Dates.** They must be full ISO 8601 date-times with a time zone, such as `2026-12-31T23:59:59-05:00`. `expires_at` must be in the future and after `starts_at`.
- **Money.** Amounts are plain dollars, such as `15` or `15.50`, with no `$` sign. They are stored as whole cents.
- **Duplicates inside the file:**
  - categories, stores and deals: the same slug
  - coupons: the same store with the same code, or the same title when there is no code
  - stores: the same website domain
- **Duplicates in the database:**
  - an existing slug means the row is skipped, unless you use `--update`
  - a live coupon with the same code for the same store means the row is skipped
  - a website domain that already belongs to another store is an error
- **Relationships.**
  - `store_slug` must exist, in the database or earlier in the same import.
  - `category_slugs` and `parent_slug` must exist.
  - Categories go two levels deep only.
- **Coupons:**
  - `offer_type` `percent` needs `discount_percent`.
  - `fixed` needs `discount_amount`.
  - Other types must leave both empty.
- **Warnings** do not stop the import. For example: a published coupon with no expiry date, or a coupon with no code whose title matches an existing one.

## Updates (`--update`)

- Only cells that are filled in are changed. An empty cell leaves the stored value as it is. To clear a value, use the admin screens (Phase 9).
- Required columns must still be filled in on update rows.
- Records are never deleted. Coupons cannot move to another store.
- Coupons are matched by `offer_id`, the 12-character ID shown in the admin and in `/out/c/{id}/` links. A row without `offer_id` always creates a new coupon.
- A row that would change nothing is reported as "unchanged".
- If a record was changed by someone else after the dry run, the import stops at that row. Run it again.

## What gets recorded

- Every created or updated record gets an entry in `audit_logs`, with actor `import-cli`. Coupon codes are never written to the audit log.
- After writing, the stored counters of every affected store are recomputed (`stats`). To repair all stores at any time:

```powershell
npm.cmd run data:recompute-stats -- --confirm <database name>
```

- If a write fails partway, the tool stops and prints what was already written. Fix the row and run it again: rows that were already written are then skipped, because they exist.

## Homepage settings

The homepage settings control:

- section thresholds and item limits
- ranking weights
- up to 3 pinned coupons (Editor's pick)

The settings have safe defaults. To see the current values:

```powershell
npm.cmd run data:home-settings
```

To change them, save that output to a file, edit it, and run:

```powershell
npm.cmd run data:home-settings -- --file home-settings.json --confirm <database name>
```

The whole file is validated before anything is saved, and the change is recorded in `audit_logs`.

## Columns

Generated from `src/features/import/rows.ts`, which is what the tool enforces.
In a CSV cell, list values use `|` as the separator, for example `aliases` or `labels`: `Brand Co|Brand`. In JSON they can be arrays.
In JSON, `true`/`false` and numbers can be written as JSON values.

### categories

| Column | Required | Rules |
|---|---|---|
| `name` | yes | Category name, up to 80 characters. |
| `slug` |  | URL slug (lowercase-hyphenated). Generated from the name when empty. |
| `parent_slug` |  | Slug of the top-level parent, for a subcategory. Two levels only. |
| `order` |  | Sort order, 0 to 10000 (default 0). Lower comes first. |
| `status` | yes | published, draft or disabled. |
| `description` |  | Up to 2000 characters. |
| `icon` |  | Icon key from the design system (optional). |

### stores

| Column | Required | Rules |
|---|---|---|
| `name` | yes | Merchant name, up to 120 characters. |
| `slug` |  | URL slug. Generated from the name when empty. |
| `website_url` | yes | Merchant website, https only, no credentials. |
| `status` | yes | published, draft or disabled. |
| `aliases` |  | Other names, separated by \|, e.g. Brand Co\|Brand. |
| `category_slugs` |  | Categories, separated by \|. A subcategory is written parent/child. |
| `description` |  | Up to 5000 characters. |
| `featured_on_home` |  | true or false (default false). Featured stores lead the homepage store lists. |
| `featured_order` |  | Order among featured stores, 0 to 10000. |
| `logo_url` |  | https logo URL on an APPROVED image host only (config/images.ts). Empty means initials. |

### coupons

| Column | Required | Rules |
|---|---|---|
| `offer_id` |  | Existing 12-character offer ID. Only with --update, to change an existing coupon. |
| `store_slug` | yes | Slug of an existing store or of a store in the same import. |
| `title` | yes | Offer title, up to 100 characters. |
| `offer_type` | yes | percent, fixed, free_shipping, bogo, free_gift, starting_price, sale or other. |
| `code` |  | The coupon code. Empty for a deal without a code. |
| `discount_percent` |  | Required for offer_type percent: a number above 0, up to 100. |
| `discount_amount` |  | Required for offer_type fixed: dollars, e.g. 15 or 15.50. |
| `currency` |  | USD (default). |
| `min_spend` |  | Minimum order in dollars, e.g. 50. |
| `description` |  | Up to 2000 characters. |
| `restrictions` |  | Terms and exclusions, up to 2000 characters. |
| `eligibility` |  | Who can use it, e.g. New customers only. |
| `products` |  | Products it applies to, up to 1000 characters. |
| `applies_to` |  | storewide, specific or unknown (default unknown). |
| `stacking` |  | allowed, not_allowed or unknown (default unknown). |
| `destination_url` |  | Offer landing page, https only. |
| `starts_at` |  | ISO 8601 date-time with a time zone, e.g. 2026-12-20T00:00:00-05:00. |
| `expires_at` |  | ISO 8601 date-time with a time zone. Must be in the future. |
| `status` | yes | published, draft or disabled. |
| `featured` |  | true or false (default false). Preferred for Today's Best Coupons. |
| `staff_pick` |  | true or false (default false). Shows a Staff pick badge. |

### deals

| Column | Required | Rules |
|---|---|---|
| `slug` |  | URL slug. Generated from the store and title when empty. |
| `store_slug` | yes | Slug of an existing store or of a store in the same import. |
| `title` | yes | Deal title, up to 150 characters. |
| `product_name` | yes | Product name, up to 200 characters. |
| `destination_url` | yes | Product page, https only. |
| `price_original` |  | Original price in dollars, if known. |
| `price_sale` |  | Current price in dollars. |
| `currency` |  | USD (default). |
| `description` |  | Up to 5000 characters. |
| `reasons` |  | Why it is a good deal, up to 2000 characters. |
| `image_url` |  | https image URL on an APPROVED image host only. Required for Today's Hottest Picks. |
| `image_alt` |  | Description of the image. Required when image_url is set. |
| `labels` |  | Staff labels separated by \|, e.g. Hot\|Editor's pick (each up to 40 characters). |
| `category_slugs` |  | Categories, separated by \|. A subcategory is written parent/child. |
| `starts_at` |  | ISO 8601 date-time with a time zone. |
| `expires_at` |  | ISO 8601 date-time with a time zone. Must be in the future. |
| `status` | yes | published, draft or disabled. |
| `featured` |  | true or false (default false). Featured deals can appear in Today's Hottest Picks. |
