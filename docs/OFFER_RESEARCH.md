# Offer research: 2026-12-15

Coupon and deal research for the 19 researched merchants (D-058). The machine-readable record is `data/research/offer-research-2026-12-15.json`. It is **not an import file**, and nothing in it has been entered into any database.

**Status of every offer below: Not verified, Unpublished.** An offer read on a merchant's page is still not "Verified" on WorthACent. Verification follows the approved rules (a recorded successful check), not a page reading.

## Method

- Only the merchant's own public pages were read, through ordinary page requests.
- No login, CAPTCHA, rate limit or access restriction was bypassed. Pages that refused (403, 429, CAPTCHA) are listed as "could not read".
- No coupon site or competitor content was copied.
- No code, discount, price or date was guessed. A value the page did not state is recorded as not stated.
- Search-engine result text is recorded separately as **unconfirmed leads**. Those offers were not seen on the merchant's page.

## Read on the official page

| Merchant | Offer as published | Code | Terms and exclusions | Expiration | Source |
|---|---|---|---|---|---|
| Best Buy | Gift-Ready Deals: save up to 50% on select gifts | None (sale) | Limited quantities. No rainchecks. Exclusions apply. | 12/17/26, 11:59 p.m. CT | bestbuy.com/top-deals |
| Best Buy | $25 bonus reward with purchase of $500 or more | None | Reward certificate, not a price reduction; full terms not read | Not stated | bestbuy.com/top-deals |
| PUMA | 50% off select styles | None (sale) | Per PUMA sale terms | **Ended** 12/15/26, 3:00 a.m. ET | us.puma.com sale terms |
| PUMA | 20% off for email or SMS sign-up | Unique one-time code (no public code) | Excludes new releases, NITRO, select Soccer, Running, Basketball and Motorsport styles, clearance and licensed jerseys; not combinable | Not stated | us.puma.com sale terms |
| Under Armour | Military and first responder discount, 20% off | None (ID.me verification) | Not combinable with promo codes, sitewide promotions or gift cards. A 20% teacher discount is also described. | Not stated | underarmour.com troop-id page |
| Under Armour | Holiday Countdown Event: up to 50% off thousands of gifts | None ("No code needed") | Not shown | Not stated | underarmour.com site banner |

## Read, no current offer

| Merchant | Finding |
|---|---|
| Nike | Promo-code terms only. Codes typically expire three months after issue; not valid on SNKRS or past orders. |
| Target | "Target Circle Deal Days has ended." |
| Newegg | Promotion landing page dated 04/27/2022 (expired). |
| eBay | /deals lists seller listings only, with no eBay-issued promotion. |

## Could not read (not bypassed)

| Result | Merchants |
|---|---|
| HTTP 403 | Sephora, New Balance, adidas, Lenovo, Staples, The Home Depot, B&H Photo, eBay coupons page |
| HTTP 429 | Chewy, Wayfair |
| CAPTCHA | Walmart |
| Timed out | HP |
| No readable text | Ulta Beauty (script-only page) |

The official page to check for each merchant is in the JSON file.

## Unconfirmed leads (search results only)

These must be checked on the official page in a normal browser before anything is entered. They must never be published or marked Verified from this list.

| Merchant | As reported in search results |
|---|---|
| HP | HOLIDAY25, 25% off select products, Dec 13–19, 2026 |
| Sephora | GIFTNOW, free same-day delivery for Beauty Insider members, ends 12/24, 12 p.m. PT |
| eBay | SHOPGIFTS20, 20% off select fashion and tech, ends 12/20 PT |
| Staples | Print code 81531, 60% off custom holiday cards and more, expires 12/19/26 |
| Ulta Beauty | Big Holiday Beauty Sale, up to 40% off, Dec 1–24 |
| New Balance | Holiday sale, up to 40% off select styles, Nov 19 – Dec 28, 2026 |
| Chewy | 35% off first Autoship order (maximum $20) |
| Lenovo | Up to $100 off for email sign-up |

## Before any offer is published

1. Open the official page and confirm the title, code, discount, terms and expiration exactly as written there.
2. Enter it with the import tool as a `draft` coupon or deal (coupons always start `unverified`), with `destination_url` set to the merchant's own page. No affiliate link may be used until an affiliate program has actually approved WorthACent.
3. Publish only after owner review. "Verified" requires a recorded verification under the approved rules.
4. Offers without a public code (sign-up codes, ID.me programs) are listed as sales or programs, never with an invented code.
5. Expired offers (PUMA 50%, Target Circle, Newegg 2022) are not entered.
