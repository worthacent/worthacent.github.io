# Image asset register

Written for the WorthACent owner. This register lists every brand logo and product photograph considered for WorthACent, with an individual finding for each.
- First check: 2026-12-14 (affiliate and official sources).
- Second check: 2026-12-14 (Wikimedia Commons, Simple Icons, Brandfetch, official brand pages; owner request, D-055).

## Two separate questions for every logo

1. **Copyright:** may the file itself be copied? This is answered per file by its licence.
2. **Trademark:** may the brand's mark be shown in this context? A public-domain copyright status does **not** answer this. Every logo here stays a trademark of its owner, and showing it must not suggest a partnership or endorsement.

## Status values

| Status | Meaning |
|---|---|
| **Dev preview only** | Copyright cleared per file (Commons public domain). Shown **only** in the development-only reference preview (`/dev/home/reference/`). Not published: that route does not exist in production builds, and the files live in a dev-only folder the production build never includes. **Production use is pending the owner's decision** on trademark use, or on written permission or affiliate creatives. |
| **Pending** | Not shown. Usable source found, but a specific problem is open (stated in the row). |
| **Excluded** | Not shown. No usable, licensed source was found. |

## Result

| | Count |
|---|---|
| Brand logos implemented in the **development-only** reference preview | **17** (13 in D-055, plus PUMA, Sephora, Wayfair and Staples in D-057) |
| Logos still pending | **2**: Lenovo and Newegg (no suitable asset); Etsy is held with its merchant |
| Brand logos approved for **production** | **0**: owner decision pending |
| Product photographs implemented | **0** |
| Image hosts added to `APPROVED_IMAGE_HOSTS` (production) | 0 |

## Logos, one row per merchant (19 shown in the preview, plus Etsy, which is held)

Every chosen file was retrieved on 2026-12-14 and checked automatically before use:
- no scripts, event handlers, `foreignObject`, embedded images, external references, DOCTYPE or entities;
- rendered and inspected visually;
- identity and currency checked against the logo used on the merchant's English Wikipedia article.

**Presentation (D-057):** profile store cards show every logo in the same full-width box, 56 px tall, with padding and `object-contain`. Square marks and long wordmarks are each shown whole, centred, at their own aspect ratio, never cropped, stretched or recoloured. The 22 px hero chips still show symbol logos only, because wordmarks are unreadable at that size.

The files are stored in `src/app/dev/home/reference/_logos/`, a dev-only folder. The unit test `tests/unit/reference-data.test.ts` repeats the safety scan on every file.

| # | Merchant | Commons file (source page) | Format, size | Commons copyright | Trademark | Status and reason |
|---|---|---|---|---|---|---|
| 1 | Nike | [File:Logo NIKE.svg](https://commons.wikimedia.org/wiki/File:Logo_NIKE.svg) | SVG 1000×356, 966 B | Public domain | Tagged as trademarked | **Dev preview only.** The current Swoosh mark. Stored as `_logos/nike.svg`. |
| 2 | adidas | [File:Adidas 2022 logo.svg](https://commons.wikimedia.org/wiki/File:Adidas_2022_logo.svg) | SVG 512×304, 337 B | Public domain | Tagged | **Dev preview only.** The logo on adidas's Wikipedia article (Badge of Sport). `_logos/adidas.svg`. |
| 3 | PUMA | [File:Puma-logo-(text).svg](https://commons.wikimedia.org/wiki/File:Puma-logo-(text).svg) | SVG 512×159 | Public domain | Tagged | **Dev preview only** (D-057). The authentic PUMA wordmark. The complete logo with the Cat exists only as a non-free "fair use" file on English Wikipedia, so the wordmark is shown alone; nothing was added or redrawn. `_logos/puma.svg`. |
| 4 | Under Armour | [File:Under armour logo.svg](https://commons.wikimedia.org/wiki/File:Under_armour_logo.svg) | SVG 302×177, 6.0 KB | Public domain | Tagged | **Dev preview only.** `_logos/under-armour.svg`. |
| 5 | New Balance | [File:New Balance logo.svg](https://commons.wikimedia.org/wiki/File:New_Balance_logo.svg) | SVG 300×165, 7.7 KB | Public domain | **Not tagged on Commons**, but New Balance is still a registered trademark | **Dev preview only.** `_logos/new-balance.svg`. |
| 6 | Walmart | [File:Walmart spark (2025).svg](https://commons.wikimedia.org/wiki/File:Walmart_spark_(2025).svg) | SVG 512×577, 2.2 KB | Public domain | Tagged. Walmart's Brand Center (search excerpt) says its logos need prior written permission. | **Dev preview only.** The 2025 Spark, which is square and legible at tile size. The full 2025 wordmark file ([File:Walmart logo (2025).svg](https://commons.wikimedia.org/wiki/File:Walmart_logo_(2025).svg), 5.3:1) is too wide for the tile. **Walmart's stated permission requirement makes production use especially dependent on permission.** `_logos/walmart.svg`. |
| 7 | Target | [File:Target Corporation logo (vector).svg](https://commons.wikimedia.org/wiki/File:Target_Corporation_logo_(vector).svg) | SVG 300×300, 220 B | Public domain | Tagged | **Dev preview only.** Bullseye mark. The stacked file [File:Target logo.svg](https://commons.wikimedia.org/wiki/File:Target_logo.svg) was **rejected** because it declares a DOCTYPE. `_logos/target.svg`. |
| 8 | eBay | [File:EBay logo.svg](https://commons.wikimedia.org/wiki/File:EBay_logo.svg) | SVG 1000×401, 3.9 KB | Public domain | Tagged. EPN rules for affiliates: logos only from EPN's Creative Gallery. | **Dev preview only.** Current four-colour wordmark. eBay's developer logo page (go.developer.ebay.com/logos) now redirects to a 404. `_logos/ebay.svg`. |
| 9 | Etsy | [File:Etsy logo.svg](https://commons.wikimedia.org/wiki/File:Etsy_logo.svg) | SVG 512×256 | Public domain | Tagged | **Pending: merchant held.** Etsy is held because of its affiliate subfolder rule (research report §9), so it is not in the preview. Etsy's press page returned 403. |
| 10 | Best Buy | [File:Best Buy logo 2018.svg](https://commons.wikimedia.org/wiki/File:Best_Buy_logo_2018.svg) | SVG 1000×584, 3.4 KB | Public domain | Tagged | **Dev preview only.** The 2018 logo, current on Best Buy's Wikipedia article. `_logos/best-buy.svg`. |
| 11 | HP | [File:HP logo 2025.svg](https://commons.wikimedia.org/wiki/File:HP_logo_2025.svg) | SVG 1014×1012, 571 B | Public domain | Tagged. HP Brand Central: logo files need a secure login, and the resource library is for partners and agencies. | **Dev preview only.** `_logos/hp.svg`. Official files are not used (login only). |
| 12 | Lenovo | [File:Lenovo logo (2015 onwards) 2.svg](https://commons.wikimedia.org/wiki/File:Lenovo_logo_(2015_onwards)_2.svg) | SVG 6750×1353 | Public domain | Tagged | **Pending (owner instruction, D-057): no suitable asset yet.** Wrong variant: The free file includes the Chinese characters 联想, so it is the China-market lockup, not the US logo. The other free file ([File:Lenovo Logo.svg](https://commons.wikimedia.org/wiki/File:Lenovo_Logo.svg), 8.6:1) is unreadable in the tile. The Lenovo press-kit index has no usage terms. The 8.6:1 file was excluded only for legibility, which the wide box now solves; it is still not used, because it has not been confirmed as Lenovo's current US logo. |
| 13 | Newegg | File:Newegg logo.svg (English Wikipedia only) | SVG | **Non-free (fair use)** | n/a | **Pending (owner instruction, D-057): no suitable asset yet.** Not freely licensed, and no free alternative was found. Simple Icons has a Newegg icon but no licence field (see below). |
| 14 | B&H Photo | [File:B&H Photo Video logo 2021.svg](https://commons.wikimedia.org/wiki/File:B%26H_Photo_Video_logo_2021.svg) | SVG 249×182, 5.5 KB | Public domain | Tagged. B&H's affiliate agreement limits affiliates to B&H-provided images; WorthACent is not an affiliate. | **Dev preview only.** `_logos/b-h-photo.svg`. |
| 15 | Sephora | [File:Sephora logo.svg](https://commons.wikimedia.org/wiki/File:Sephora_logo.svg) | SVG 512×66 | Public domain | Tagged | **Dev preview only** (D-057). A 7.8:1 wordmark, now readable in the wide logo box of the profile cards (about 31 px tall at 1440 px). `_logos/sephora.svg`. |
| 16 | Ulta Beauty | [File:Ulta Beauty logo.svg](https://commons.wikimedia.org/wiki/File:Ulta_Beauty_logo.svg) | SVG 512×207, 4.6 KB | Public domain | Tagged | **Dev preview only** (cards). Too small for the 22 px hero chips, so chips show the name only. `_logos/ulta-beauty.svg`. |
| 17 | Wayfair | [File:Wayfair 2024 logo.svg](https://commons.wikimedia.org/wiki/File:Wayfair_2024_logo.svg) | SVG 1000×233 | Public domain | Tagged | **Dev preview only** (D-057). The 4.3:1 lockup (mark and wordmark), whole, in the wide logo box. Contains editor metadata (Inkscape/RDF), which renders nothing and passed the safety scan. `_logos/wayfair.svg`. |
| 18 | The Home Depot | [File:The Home Depot logo.svg](https://commons.wikimedia.org/wiki/File:The_Home_Depot_logo.svg) | SVG 227×228, 13.8 KB | Public domain | Tagged | **Dev preview only.** `_logos/the-home-depot.svg`. |
| 19 | Chewy | [File:Chewy pet food logo.svg](https://commons.wikimedia.org/wiki/File:Chewy_pet_food_logo.svg) | SVG 520×200, 2.4 KB | Public domain | **Not tagged on Commons**, but Chewy is still a trademark | **Dev preview only** (cards). `_logos/chewy.svg`. |
| 20 | Staples | [File:Staples, Inc. logo.svg](https://commons.wikimedia.org/wiki/File:Staples,_Inc._logo.svg) | SVG 184×39 | Public domain | Tagged | **Dev preview only** (D-057). The 4.7:1 wordmark, in the wide logo box. `_logos/staples.svg`. |

Image URLs: each Commons page links its original file on `upload.wikimedia.org`. For example, Nike is `https://upload.wikimedia.org/wikipedia/commons/a/a6/Logo_NIKE.svg`. The files are stored locally, so no external host is contacted at runtime.

**Hero chips:** chips are 22 px, so they show only symbol logos (Nike, adidas, Under Armour, Walmart, Target, HP, The Home Depot). Wordmark logos appear on the 44 px store cards only.

## Other sources checked

| Source | Finding |
|---|---|
| **Simple Icons** (simpleicons.org, package v16.41.0 data) | Has 11 of the 20 brands: Nike, adidas, PUMA, Under Armour, New Balance, Target, eBay, Etsy, HP, Lenovo, Newegg. **None** of these 11 entries carries a `license` field. Simple Icons' disclaimer says the project is CC0 "though that doesn't mean to imply that all icons within the project are also CC0", and asks users to "seek the correct permissions". Its icons are single-colour redraws, which do not preserve multi-colour identities such as eBay's. **Not used.** Walmart, Best Buy, B&H, Sephora, Ulta, Wayfair, Home Depot, Chewy and Staples are not in Simple Icons. |
| **Brandfetch** (brandfetch.com) | Its terms and developer pages returned HTTP 403 to automated reading, so its licence terms and its account requirements could not be checked. **Not used:** no licence was confirmed, and no account may be created. |
| **HP Brand Central** | Logo files sit behind a secure login, in a resource library aimed at partners and agencies. No public licence for third parties. |
| **eBay developer logos** | The old URL now redirects to a 404. |
| **Lenovo press kits** | An index of event press kits with no logo usage terms. |
| **Etsy press page** | HTTP 403. |
| **Walmart Brand Center** | Search excerpt: Walmart's logos need prior written permission. |
| Affiliate creatives (all programs) | Available only after acceptance; see the first check below. |

## Product photographs

**0 implemented.** Nothing changed since the first check:
- Merchant product photos are copyrighted and offered only to accepted affiliates, through Nike's product feed, Walmart's data feeds, eBay's Buy API, Newegg's catalogue and B&H-provided images.
- Target's terms prohibit using its product images.
- Commons has no current, licensed product photographs matched to specific products of these merchants, and stock or AI images are ruled out.

The reference preview therefore shows **no product imagery**, and the synthetic preview keeps its generic icons.

## Production path

Before any logo appears in production, the owner decides one of the following:
- accept the trademark position for identifying merchants with free files (ideally with legal advice), or
- obtain written permission or affiliate creatives.

The mechanics are already in place:
1. **Hosted creatives:** add the host to `APPROVED_IMAGE_HOSTS` and set `logo_url` through the import tool.
2. **Local files:** move the approved SVGs to a production asset folder and allow same-site `logo_url` paths. This is a small reviewed change.

`MerchantLogo` already provides:
- fixed size and no layout shift;
- `object-fit: contain`;
- empty alt text, because the name is always adjacent;
- initials when there is no logo **or the image fails to load** (added in D-055);
- lazy loading (the `next/image` default).

## First check (2026-12-14): affiliate and official sources

| Merchant | What the affiliate and official sources say |
|---|---|
| Nike | Banners for accepted affiliates; public logo page is internal |
| adidas, PUMA, New Balance, Lenovo, Sephora, The Home Depot, Staples, HP | Program pages unreadable (403 or timeout); no public licence |
| Under Armour, Newegg, Ulta Beauty, Wayfair, Chewy, Best Buy | Creatives for accepted affiliates; rules not public |
| Walmart | Prior written permission (Brand Center) |
| Target | Terms bar commercial use of content and images |
| eBay | Creative Gallery only, unmodified |
| Etsy | Trademark policy: do not imply that Etsy runs or endorses the site |
| B&H Photo | Only B&H-provided images, for affiliates |
