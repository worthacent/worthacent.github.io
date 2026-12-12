# MASTER DEVELOPMENT PROMPT — WORTHACENT.COM

> **Status:** Permanent project requirements document, supplied by the project owner on 2026-12-12.
> This file is kept verbatim. Do not edit its requirements without the owner's approval.
> Analysis of confirmed vs. proposed vs. outstanding items lives in `docs/PROJECT_REQUIREMENTS.md`.
> Owner decisions that refine or override items below are recorded in `docs/DECISIONS.md`.

## 1. Your Role

Act as a senior full-stack software engineer, UI/UX designer, database architect, technical SEO specialist, security engineer and software quality assurance specialist with extensive experience building scalable, production-ready coupon, deals and affiliate marketing platforms.

Your task is to develop a complete, modern, scalable, database-driven coupon and deals website named **WorthACent**.

Website domain: https://worthacent.com/

This must be a real, fully functional application, not a static website, frontend demonstration or collection of nonfunctional UI components.

## 2. Strict Working Instructions

Follow these instructions throughout the project:

- Do not make assumptions about competitor functionality.
- Do not invent features, statistics, merchant information or business requirements.
- Distinguish confirmed requirements from proposed functionality.
- Ask me for clarification whenever an important requirement is unclear.
- Inspect existing project files and configurations before making changes.
- Do not overwrite existing working functionality unnecessarily.
- Use official documentation to verify package compatibility and implementation methods.
- Do not use deprecated packages or unsupported development practices.
- Do not add unnecessary dependencies.
- Do not leave broken buttons, dummy links, unfinished forms or nonfunctional components in production.
- Do not hardcode dynamic website information.
- Do not expose private credentials, database connection strings or API keys.
- Do not fabricate coupon verification records, customer reviews, usage counts or live activity.
- Do not claim functionality is complete until it has been tested.
- Do not copy competitor source code, proprietary content, logos or copyrighted design assets.
- Build reusable, maintainable and scalable components.
- Maintain a development checklist and document important technical decisions.
- If you cannot access or inspect a competitor feature, inform me. I can provide screenshots and manually test that functionality.

## 3. Project Overview

**Website name:** WorthACent

**Domain:** worthacent.com

**Website type:** Coupon codes, promotional deals, merchant directory, shopping reviews and coupon verification platform.

**Target market:** United States as the initial proposed market. Confirm this before implementing market-specific requirements.

**Language:** United States English, subject to market confirmation.

**Primary business objectives:**

- Help users discover working coupon codes.
- Help users find discounts and shopping deals.
- Build a comprehensive merchant directory.
- Generate revenue through affiliate marketing.
- Allow community members to contribute coupons, deals and reviews.
- Establish trust through transparent coupon verification.
- Generate organic traffic through SEO, AEO and GEO.
- Build a long-term, scalable shopping platform.

## 4. Reference Websites

Use the following two websites as functional and visual references:

### WorthEPenny

https://www.worthepenny.com/

### SimplyCodes

https://simplycodes.com/

WorthACent should combine the strongest layout patterns and functionality of these two websites while maintaining its own branding, original content and visual identity.

The reference websites have already been partially inspected, and I have screenshots of their homepages, coupon pages, coupon submission forms, hot deal submission forms and coupon reveal popups.

Ask me for the relevant screenshots when necessary rather than guessing their exact designs.

Reference websites use different architectures:

WorthEPenny:

`https://omnisend.worthepenny.com/coupon/`

SimplyCodes:

`https://simplycodes.com/store/vistaprint.com`

WorthACent must use clean subdirectory-based URLs, not separate merchant subdomains.

Example:

`https://worthacent.com/store/nike/`

The competitors' internal technologies, databases, verification algorithms and backend processes have not been confirmed. Do not claim to know them.

## 5. Technology Stack

Use the following confirmed core technologies:

- Next.js with App Router.
- TypeScript.
- MongoDB as the primary database.
- React through Next.js.
- Light website theme.
- Clean URL architecture.

Recommended implementation technologies:

- Tailwind CSS for styling.
- Official MongoDB Node.js driver for database connectivity.
- Zod or another appropriate schema validation library.
- React Hook Form where appropriate.
- A compatible authentication solution.
- A lightweight, accessible charting library where needed.
- Git and GitHub for version control.
- ESLint and TypeScript strict mode.

Evaluate recommended dependencies before installation. Explain why each major dependency is required.

Do not use MySQL, PostgreSQL or another primary database in place of MongoDB.

Do not automatically introduce Prisma, Mongoose or another database abstraction without explaining its necessity and compatibility.

Use Server Components by default where appropriate. Use Client Components only where browser-side interaction or state management is required.

The application must support server-side rendering, dynamic routing, caching, secure server-side data access and appropriate revalidation.

Use the Node.js runtime for MongoDB-dependent server functionality unless a supported alternative has been verified.

## 6. Brand Identity and Design System

Create a new, independent brand identity for WorthACent.

The website must use a light theme.

The following brand direction is proposed, not finalized:

| Element | Proposed value |
|---|---|
| Primary color | #059669 |
| Secondary color | #064E3B |
| Background | #FFFFFF |
| Alternate background | #F5F7F8 |
| Headings | #172B25 |
| Secondary text | #64748B |
| Featured offers | #F59E0B |
| Failed or expired status | #DC2626 |
| Borders | #E2E8F0 |
| Typography | Inter |
| Tagline | Every cent counts. |

Present the proposed branding for approval before treating it as final.

Create a consistent design system covering:

- Color variables.
- Typography scales.
- Heading styles.
- Button variants.
- Input fields.
- Card components.
- Dropdown menus.
- Modal windows.
- Status indicators.
- Coupon verification badges.
- Icons.
- Spacing.
- Container widths.
- Borders and shadows.
- Loading skeletons.
- Empty states.
- Error states.
- Success messages.
- Responsive breakpoints.
- Hover, focus and active states.

The website should look professional, modern, clean and trustworthy.

Avoid excessive gradients, oversized headings, excessive animations and generic AI-generated template aesthetics.

## 7. Global Website Header

Create a reusable global header inspired by WorthEPenny's navigation structure.

Include:

- WorthACent logo.
- Stores navigation.
- Categories navigation.
- Deals navigation.
- Holidays navigation.
- Global search bar.
- Account or Sign In button.
- Submit + button.

The Submit + dropdown must contain:

1. Add a Hot Deal.
2. Write a Review.
3. Submit a Coupon.

The exact competitor Stores, Categories, Holidays and Account dropdown behavior has not been fully verified. Implement proposed accessible navigation and request screenshots if exact reference behavior is required.

Header requirements:

- Responsive desktop and mobile versions.
- Accessible dropdown navigation.
- Keyboard navigation.
- Proper focus management.
- Mobile hamburger menu.
- Functional navigation links.
- Search autocomplete.
- Logged-in and logged-out account states.

Browser extension promotional bars should only be included when a real WorthACent browser extension exists.

## 8. Homepage Design and Functionality

Create the homepage using a combination of WorthEPenny and SimplyCodes.

Use the following proposed section order.

### Section 1: Global Header

Display logo, navigation, search, account and submission controls.

### Section 2: Search-First Hero

Inspired by SimplyCodes.

Include:

- Clear primary heading.
- Short website introduction.
- Large merchant search field.
- Find Codes button.
- Popular merchant suggestions.
- Responsive two-column layout.

The left side should contain the main search experience.

The right side should contain real recent coupon activity when sufficient verification records exist.

Do not generate fake live activity. If no activity exists, display a legitimate empty state or hide the section.

### Section 3: Website Statistics

Display real database-driven statistics such as:

- Total active stores.
- Total active coupons.
- Total verified coupons.
- Recent verification checks.
- Community contributions.

Only display metrics that can be calculated accurately.

### Section 4: Popular Verified Stores

Inspired by WorthEPenny.

Create merchant cards containing:

- Store logo.
- Store name.
- Available coupon count.
- Verified coupon count.
- Best available discount.
- Latest verification timestamp where available.

Each merchant card must link to its dedicated store page.

### Section 5: Today's Best Coupons

Create featured coupon cards containing:

- Merchant logo.
- Discount amount.
- Coupon title.
- Verification status.
- Show Code or Get Deal button.

Featured offers must be selected through actual database records and configurable administrative rules.

### Section 6: Stores by Category

Inspired by SimplyCodes.

Include category filter tabs and merchant cards.

Proposed categories:

- Fashion.
- Electronics.
- Health and Beauty.
- Software.
- Home and Garden.
- Food and Drinks.
- Travel.
- Sports.
- Gifts.
- Education.
- Business Services.

Categories must be editable from the admin dashboard. The list above is an initial proposal.

Category filtering must update the displayed merchant cards correctly.

### Section 7: Today's Hottest Picks

Inspired by WorthEPenny.

Display promotional product deal cards containing:

- Product image.
- Merchant name.
- Deal title.
- Current price.
- Original price, if known.
- Discount percentage, if calculable.
- Deal button.

Use responsive carousel controls or a grid where appropriate.

### Section 8: Latest Shopping Deals

Create a two-column desktop section.

Main column:

- Latest product deal feed.
- Product thumbnails.
- Deal titles.
- Prices.
- Discounts.
- Merchant names.
- Submission or publication timestamps.
- Get Deal buttons.

Optional community features:

- Save deal.
- Like or vote.
- Comments.
- Share.

The competitor behavior of these community controls remains unverified. Treat them as proposed WorthACent features.

Right sidebar:

- Popular shopping guides.
- Trending deals.
- Featured merchants.
- Relevant editorial content.

### Section 9: Community Reviews

Display approved, genuine customer reviews.

Include:

- Merchant name.
- Reviewer display name.
- Star rating.
- Review excerpt.
- Publication date.
- Link to the full review.

Never fabricate reviews or ratings.

### Section 10: How We Verify Coupons

Explain the actual verification methods implemented by WorthACent.

Do not claim automated cart testing, hand-testing or real checkout verification unless these processes genuinely exist.

### Section 11: Shopping Guides and Research

Display published articles covering:

- Shopping guides.
- Savings tips.
- Coupon research.
- Original savings statistics.
- Coupon verification methodology.

### Section 12: Browse Stores A–Z

Include alphabetical navigation from A to Z and 0–9.

Each option should lead to the corresponding merchant directory page.

### Section 13: Global Footer

Include:

- Popular stores.
- Categories.
- Shopping resources.
- Company information.
- Community links.
- About us.
- Contact us.
- Privacy policy.
- Terms and conditions.
- Affiliate disclosure.
- Coupon verification methodology.
- Social links, when real profiles exist.
- Copyright.

Do not create fake social profiles, app download links or browser extension links.

## 9. Website URL Architecture

Implement clean, scalable and consistent URLs.

Use a consistent trailing-slash policy.

### Public pages

- `/`
- `/stores/`
- `/stores/a/`
- `/store/[slug]/`
- `/store/[slug]/reviews/`
- `/categories/`
- `/category/[slug]/`
- `/category/[slug]/[subcategory]/`
- `/deals/`
- `/deal/[slug]/`
- `/holidays/`
- `/holidays/[slug]/`
- `/student-discounts/`
- `/military-discounts/`
- `/search/`
- `/live-verification/`
- `/how-we-verify/`
- `/research/`
- `/blog/`
- `/blog/[slug]/`
- `/author/[slug]/`
- `/about/`
- `/contact/`
- `/privacy-policy/`
- `/terms-and-conditions/`
- `/affiliate-disclosure/`

### Community pages

- `/submit-coupon/`
- `/submit-deal/`
- `/submit-review/`

### Authentication and user account pages

- `/login/`
- `/register/`
- `/forgot-password/`
- `/reset-password/`
- `/account/`
- `/account/profile/`
- `/account/coupons/`
- `/account/deals/`
- `/account/reviews/`
- `/account/saved/`
- `/account/notifications/`

### Administration pages

- `/admin/`
- `/admin/stores/`
- `/admin/coupons/`
- `/admin/deals/`
- `/admin/categories/`
- `/admin/reviews/`
- `/admin/users/`
- `/admin/submissions/`
- `/admin/verifications/`
- `/admin/affiliate-links/`
- `/admin/articles/`
- `/admin/authors/`
- `/admin/media/`
- `/admin/seo/`
- `/admin/redirects/`
- `/admin/settings/`
- `/admin/audit-logs/`

These routes represent our proposed full platform architecture. Do not publish empty pages simply to satisfy the URL list.

Use dynamic routes and reusable templates rather than creating separate source files for every merchant.

## 10. Individual Store Coupon Page

The merchant coupon page is one of the most important website templates.

Example:

`https://worthacent.com/store/nike/`

Combine WorthEPenny's traditional coupon listing structure with SimplyCodes' verification and savings information.

### Left Sidebar

Include:

- Merchant logo.
- Merchant name.
- Genuine customer rating and review count.
- Visit Store button.
- Coupons and Reviews navigation.
- Coupon type filters.
- Discount type filters.
- Coupon analyst information, when assigned.
- Last updated timestamp.
- Total active offers.
- Available coupon codes.
- Available direct deals.
- Verified coupon count.
- Best available discount.
- Today's top offers.
- Shopping and savings tips.
- Related merchants.
- Merchant description.
- Official merchant website link.

Do not display analyst profiles, cashback offers or merchant ratings without supporting records.

### Main Content

Use the following proposed layout:

1. Breadcrumb navigation.
2. Merchant-specific H1.
3. Direct-answer coupon summary.
4. Section navigation.
5. Today's Best Offer.
6. Active verified coupon listings.
7. Other active coupons with accurate verification labels.
8. Direct shopping deals.
9. Show More or pagination controls.
10. Coupon verification history.
11. Recent merchant coupon activity.
12. Historical discount charts, when sufficient data exists.
13. Community savings tips.
14. Related merchant discounts.
15. How to apply a coupon.
16. Special discounts.
17. Merchant shopping information.
18. Shipping, returns and payment policies, when verified.
19. Genuine customer reviews.
20. Store-specific FAQs.
21. Global footer.

Expired coupons may be displayed in a separate clearly labeled section when useful. They must never be presented as active offers.

### Dynamic H1 Example

Nike Coupon Codes & Promo Codes — December 2026

Generate month and year dynamically when appropriate, but do not falsely imply that coupons have been recently tested.

### Direct Answer

Generate a concise, accurate summary from actual merchant and coupon records.

Include the best verified discount, active coupon count and latest verification information when available.

Do not generate unsupported statistics.

## 11. Coupon Card Design

Create reusable coupon card components.

A standard coupon card should support:

- Merchant logo.
- Discount amount.
- Discount type.
- Coupon title.
- Coupon description.
- Coupon or sale indicator.
- Verified or unverified status.
- Featured offer badge.
- Staff Pick badge when manually assigned.
- Storewide or product-specific indicator.
- Last successful usage timestamp.
- Recorded usage or verification count.
- Success percentage or health score, when a documented calculation exists.
- Show Code button.
- Get Deal button.
- Expandable verification history.

Support multiple offer types:

- Percentage discount.
- Fixed-amount discount.
- Free shipping.
- Buy One Get One.
- Free gift.
- Starting-price promotion.
- Direct sale.
- Other configurable offers.

The discount amount should be visually prominent, similar to WorthEPenny's coupon cards.

Do not display misleading success percentages when there are insufficient valid verification records.

## 12. Confirmed Coupon Reveal Functionality

This specific behavior has been manually tested and confirmed on both competitor websites.

Implement the same user flow.

### Original state

The user is visiting a merchant coupon page.

Example:

`https://worthacent.com/store/nike/`

The user clicks Show Code.

### Required browser behavior

Two actions occur from the same user interaction:

**Original browser tab:**

Redirect to the configured merchant destination.

**New browser tab:**

Open the WorthACent merchant page and display the selected coupon in a modal popup.

Proposed new tab URL:

`https://worthacent.com/store/nike/?offer=UNIQUE_OFFER_ID`

The correct coupon must be identified from a validated offer ID.

### Competitor reference URLs

WorthEPenny confirmed example:

`https://omnisend.worthepenny.com/coupon/?OfferId=f673a61ef3f4525d`

SimplyCodes confirmed example:

`https://simplycodes.com/store/vistaprint.com#verified-promos-section`

WorthACent will use an offer-specific identifier as its proposed implementation.

Do not guess how SimplyCodes internally identifies the selected coupon.

### Coupon Copy Behavior

This requirement is confirmed through manual competitor testing.

Do not automatically copy the coupon code to the clipboard when the user clicks Show Code.

Only copy the code after the user explicitly clicks the Copy button.

After a successful clipboard action, display a confirmation such as:

"Code copied to clipboard."

If copying fails, provide a clear error or manual copying fallback.

### Popup Requirements

Combine WorthEPenny's simple coupon reveal with SimplyCodes' detailed information.

Include:

- Merchant logo.
- Discount heading.
- Coupon title.
- Revealed coupon code.
- Copy button.
- Copy confirmation.
- Coupon restrictions.
- Minimum order requirement, when applicable.
- Applicable products.
- Customer eligibility.
- Expiration date, if known.
- Coupon stacking information, if known.
- Did this code work?
- Yes button.
- No button.
- Shop at Store button.
- Close button.
- Background overlay.

Ensure keyboard accessibility, focus trapping and Escape-key dismissal.

### Browser Compatibility

Handle popup blockers and clipboard permission errors.

If the new tab cannot open, preserve the user's ability to view and copy the coupon in the current tab. Provide a clear merchant link as a fallback.

Do not lose the coupon code when a browser blocks the new tab.

### Affiliate Tracking

Support merchant-level and offer-level affiliate destinations.

Use the configured affiliate link when available and permitted by the affiliate network.

Otherwise, use the approved merchant destination.

Track redirect clicks separately from verified coupon usage.

Do not count a Show Code click as a successful coupon redemption.

## 13. Get Deal Functionality

Get Deal is used for offers that do not require a coupon code.

Proposed behavior:

- Validate the selected deal.
- Record a legitimate outbound click.
- Redirect the user to the approved merchant or product destination.
- Use the configured affiliate link where applicable.

The exact competitor Get Deal behavior has not yet been manually confirmed. Ask me if exact replication is necessary.

Do not display a fake coupon code for a direct deal.

## 14. Search System

Develop a real global search system connected to MongoDB.

Search should support:

- Merchant names.
- Merchant aliases.
- Merchant domains.
- Categories.
- Subcategories.
- Coupons and deals where appropriate.

Include:

- Autocomplete suggestions.
- Merchant logos in suggestions.
- Keyboard selection.
- Debounced requests.
- Loading states.
- No-results states.
- Search results page.
- Case-insensitive matching.
- Relevant result ordering.
- Graceful handling of special characters.
- Protection against abusive requests.

Use suitable MongoDB indexes.

If MongoDB Atlas Search is proposed, verify whether the selected database deployment supports it. Provide a supported alternative when unavailable.

Do not assume a specific competitor search algorithm.

## 15. Store Directory

Develop:

`/stores/`

Include:

- Searchable store directory.
- A–Z navigation.
- Number-based navigation.
- Category filters.
- Merchant logos.
- Merchant names.
- Active coupon counts.
- Verified coupon counts.
- Best available discounts.
- Pagination or accessible incremental loading.

Use real merchant records.

Implement stable filtering and pagination without creating uncontrolled duplicate indexable URLs.

## 16. Categories and Subcategories

Develop a dynamic category system.

Each category must support:

- Name.
- Slug.
- Description.
- Parent category.
- Icon or image.
- Related merchants.
- Related deals.
- SEO title.
- Meta description.
- Publication status.

Allow merchants to belong to multiple relevant categories.

Provide dedicated category and subcategory pages.

Do not hardcode the category hierarchy into frontend components.

Administrators must be able to add, edit, reorder and disable categories.

## 17. Hot Deals System

Create a complete product deals system.

### Deals Directory

`/deals/`

Support:

- Deal listing.
- Product images.
- Store filters.
- Category filters.
- Price filters.
- Discount filters.
- Latest deals.
- Featured deals.
- Expiration status.
- Pagination.
- Direct deal links.

### Individual Deal Page

`/deal/[slug]/`

Support:

- Product name.
- Product images.
- Merchant information.
- Original price.
- Sale price.
- Discount amount.
- Coupon code, when required.
- Deal description.
- Restrictions.
- Expiration date.
- Get Deal or Show Code button.
- Related deals.
- Community engagement, if approved.

Do not invent prices or discount information.

Calculate discount percentages only when valid original and sale prices are available.

## 18. Community Submission System

WorthEPenny has been visually confirmed to provide a Submit + menu containing coupon, hot deal and review submission options.

WorthACent must provide equivalent community contribution interfaces.

Guest submission permissions remain unconfirmed. Confirm whether login is required before publishing the final authentication workflow.

### Submit a Coupon

Based on the inspected WorthEPenny form, include:

- Offer link — required.
- Coupon code — optional.
- Discount type — required.
- Coupon title — required, maximum 100 characters.
- Expiration date — optional.
- Submit button.
- Cancel button.
- Public submission disclaimer.

Proposed additional fields:

- Merchant selection.
- Coupon description.
- Minimum order value.
- Restrictions.
- Applicable products.
- Verification evidence.

Validate required fields on both client and server.

### Submit a Hot Deal

Based on the inspected WorthEPenny form, include:

- Deal title.
- Reasons to recommend.
- Product image upload.
- Product link.
- Product name.
- Product introduction.
- Discount type.
- Original price.
- Sale price.
- Promo code.
- Start date.
- Expiration date.
- Additional details.
- Custom and predefined labels.
- Submit and Cancel controls.

Confirm exact required versus optional fields where they were not verified.

### Write a Review

The existence of this feature is confirmed, but the complete competitor review form has not been inspected.

Proposed WorthACent review fields:

- Select merchant.
- Star rating.
- Review title.
- Review description.
- Optional supporting evidence.
- Submit button.

Do not claim these fields are an exact competitor reproduction.

### Submission Moderation

Recommended workflow:

1. User submits content.
2. Validate and sanitize the submission.
3. Check for possible duplicates and spam.
4. Add the submission to a moderation queue.
5. Administrator reviews the submission.
6. Administrator approves or rejects it.
7. Approved content becomes publicly visible.
8. The submitter can view the submission status.

Keep user-submitted claims separate from verified platform information.

## 19. Customer Review System

Build a genuine merchant review system.

Support:

- Star ratings.
- Review title.
- Written review.
- Reviewer display name.
- Submission date.
- Review moderation.
- Average rating.
- Total approved reviews.
- Rating distribution.
- Review reporting.
- Helpful or unhelpful voting, if approved.
- Review pagination.

Average ratings must be calculated from eligible approved reviews.

Do not describe reviewers as verified purchasers unless there is a real purchase-verification process.

Do not create fake reviews or import competitor reviews without authorization.

## 20. User Authentication and Dashboard

Develop secure authentication functionality.

Recommended features:

- User registration.
- Login.
- Logout.
- Email verification.
- Forgot password.
- Reset password.
- Secure session management.
- Profile editing.
- Account deletion.

Social authentication is optional and must only be implemented with approved provider credentials.

### User Dashboard

Include:

- Profile.
- My coupon submissions.
- My deal submissions.
- My reviews.
- Saved coupons.
- Saved merchants.
- Saved deals.
- Submission status.
- Contribution history.
- Notifications.
- Account settings.

### User Roles

Proposed roles:

- Visitor.
- Registered user.
- Moderator.
- Editor.
- Administrator.
- Super administrator.

Implement server-side role-based access control.

Do not rely only on hiding frontend buttons or navigation links.

Users must never be able to grant themselves administrative privileges.

## 21. MongoDB Database Architecture

Design a production-ready MongoDB data model.

Use appropriate collections, document references, embedded documents, validation rules and indexes.

Do not blindly recreate a relational MySQL schema inside MongoDB.

Proposed collections:

### `users`

Store:

- User ID.
- Display name.
- Email.
- Authentication-related information.
- Role.
- Verification status.
- Account status.
- Profile image reference.
- Created and updated timestamps.

If password authentication is used, store only securely hashed passwords.

### `stores`

Store:

- Merchant ID.
- Merchant name.
- Unique slug.
- Official domain.
- Website URL.
- Approved affiliate destination.
- Logo reference.
- Description.
- Category references.
- Merchant aliases.
- Shopping policies.
- Publication status.
- SEO metadata.
- Created and updated timestamps.

### `categories`

Store:

- Category ID.
- Name.
- Slug.
- Parent category reference.
- Description.
- Icon.
- Image.
- Display order.
- Publication status.
- SEO metadata.

### `coupons`

Store:

- Unique offer ID.
- Merchant reference.
- Coupon code.
- Offer type.
- Coupon title.
- Description.
- Discount value.
- Discount unit.
- Currency where applicable.
- Minimum spending requirement.
- Restrictions.
- Eligibility information.
- Applicable products.
- Destination URL or affiliate link reference.
- Start date.
- Expiration date.
- Publication status.
- Verification status.
- Featured status.
- Staff Pick status.
- Source information.
- Last verified timestamp.
- Submitter reference.
- Created and updated timestamps.

### `deals`

Store:

- Unique deal ID.
- Merchant reference.
- Category references.
- Product name.
- Unique slug.
- Title.
- Description.
- Images.
- Original price.
- Sale price.
- Currency.
- Discount information.
- Associated coupon reference.
- Approved destination.
- Start and expiration dates.
- Publication status.
- Submitter reference.
- Featured status.
- Created and updated timestamps.

### `reviews`

Store:

- Review ID.
- Merchant reference.
- User reference.
- Rating.
- Review title.
- Review content.
- Moderation status.
- Supporting evidence reference, if permitted.
- Created and updated timestamps.

### `coupon_verifications`

Store:

- Verification ID.
- Coupon reference.
- Verification source.
- Result.
- Evidence reference.
- Tester or contributor reference.
- Verification timestamp.
- Test details.
- Evidence moderation status.

### `coupon_votes`

Store:

- Coupon reference.
- User or privacy-conscious session identifier.
- Working or failed feedback.
- Timestamp.
- Eligibility or moderation information.

### `click_events`

Store:

- Store, coupon or deal reference.
- Event type.
- Timestamp.
- Approved destination reference.
- Appropriate deduplication information.

Avoid unnecessary collection of personal information.

### `affiliate_links`

Store:

- Merchant reference.
- Optional offer reference.
- Affiliate network.
- Approved destination.
- Active status.
- Campaign information.
- Created and updated timestamps.

### `submissions`

Store:

- Submission type.
- Submitter.
- Submitted content.
- Moderation status.
- Moderator.
- Moderation notes.
- Created and updated timestamps.

### Additional proposed collections

- `saved_items`
- `articles`
- `authors`
- `media`
- `notifications`
- `settings`
- `redirects`
- `audit_logs`
- `seo_metadata`
- `daily_statistics`
- Authentication-related collections as required by the selected authentication solution.

Before implementation, review which collections should be separate and which information should be embedded.

Define:

- MongoDB JSON Schema validation where appropriate.
- Application-level validation.
- Unique slug and normalized-email indexes.
- Merchant and coupon relationship indexes.
- Search indexes.
- Publication and expiration indexes.
- Compound indexes for commonly used queries.
- Duplicate coupon detection rules.
- Timestamp standards.
- Referential integrity handling.
- Data deletion and retention policies.

Reuse database connections appropriately.

Do not expose MongoDB directly to the browser.

All database operations must pass through authorized server-side logic.

Use environment variables for the MongoDB connection URI and database name.

## 22. Coupon Verification System

Implement an honest and transparent verification architecture.

Separate publication status from verification status.

### Publication status

- Draft.
- Pending review.
- Published.
- Rejected.
- Disabled.

### Verification status

- Unverified.
- Verified.
- Failed.
- Expired, or derived expiration state where appropriate.

### Potential verification sources

- Administrator testing.
- Merchant confirmation.
- Documented community checkout results.
- Automated cart testing, only if genuinely implemented.

User feedback must not automatically be treated as independently verified checkout evidence.

Define explicit rules for:

- When a coupon becomes verified.
- When verification becomes stale.
- When failed reports require rechecking.
- How repeated votes are handled.
- How conflicting verification records are handled.
- How expired offers are removed from active results.
- How verification timestamps are calculated.

### Success Percentage

Do not invent a success percentage.

If approved, calculate the rate using eligible successful verification records divided by total eligible completed verification records.

Display sufficient sample-size context.

A separate coupon health score requires a documented, approved calculation. Do not copy an unknown competitor algorithm.

### Live Verification Feed

Generate activity from actual verification records.

Support:

- New verification event.
- Successful verification.
- Failed verification.
- Newly approved coupon.
- Merchant link.
- Event timestamp.

Do not generate simulated activity to make the platform appear active.

### Historical Analytics

When sufficient data exists, provide:

- Weekly verification activity.
- Monthly coupon availability.
- Historical discount trends.
- Average observed discounts.
- Verified coupon counts.

All charts must use genuine records.

If historical data is insufficient, hide the chart or display an appropriate empty state.

## 23. Administrator Dashboard

Build a secure administration system that allows website management without editing source code.

### Dashboard Overview

Display actual platform statistics:

- Published stores.
- Active coupons.
- Verified coupons.
- Expired coupons.
- Published deals.
- Pending submissions.
- Registered users.
- Approved reviews.
- Outbound affiliate clicks.

### Store Management

Allow authorized administrators to:

- Add stores.
- Edit stores.
- Upload merchant logos.
- Configure categories.
- Manage merchant URLs.
- Configure affiliate links.
- Edit store descriptions.
- Configure SEO metadata.
- Publish or disable stores.
- Merge duplicate merchant records where safe.

### Coupon Management

Allow administrators to:

- Add coupons.
- Edit coupons.
- Set discount types.
- Configure coupon restrictions.
- Set expiration dates.
- Associate coupons with stores.
- Approve or reject submissions.
- Record verification evidence.
- Mark offers as featured.
- Manage publication status.
- Identify duplicates.
- Bulk import coupons through validated CSV files.
- Preview import errors before committing changes.

### Deal Management

Support:

- Adding and editing deals.
- Product images.
- Price management.
- Expiration dates.
- Merchant relationships.
- Featured deals.
- Submission moderation.

### Category Management

Support:

- Categories and subcategories.
- Category descriptions.
- Icons.
- Display order.
- SEO metadata.

### Review Management

Support:

- Review moderation.
- Spam reporting.
- Approval and rejection.
- Evidence review.
- Appropriate removal of policy-violating content.

### User Management

Support:

- User search.
- Role management.
- Account status.
- Moderation actions.
- Contribution history.

Protect super administrator privileges.

### Affiliate Management

Support:

- Merchant-level affiliate links.
- Offer-level affiliate links.
- Active and inactive statuses.
- Outbound click reporting.
- Destination validation.

Only calculate conversions, revenue or commissions if actual affiliate network data is available.

### Content Management

Support:

- Shopping guides.
- Research articles.
- Authors.
- Analyst profiles.
- Draft and published content.
- Featured articles.
- Article metadata.

### Homepage Management

Allow authorized administrators to manage:

- Featured stores.
- Featured coupons.
- Featured deals.
- Category ordering.
- Promotional banners.
- Section visibility.
- Featured articles.

### SEO Management

Support:

- Page-specific meta titles.
- Meta descriptions.
- Canonical overrides with validation.
- Social sharing images.
- Indexing controls.
- Redirects.
- Sitemap inclusion rules.
- SEO preview.

### Audit Logs

Record important administrative actions, including:

- Content changes.
- Moderation decisions.
- Role changes.
- Affiliate destination changes.
- Redirect changes.
- Settings changes.

## 24. SEO, AEO and GEO Requirements

WorthACent must be developed with technical SEO as a core requirement.

Do not treat SEO as an afterthought.

### Technical SEO

Implement:

- Server-rendered public content.
- Crawlable semantic HTML.
- Clean dynamic URLs.
- Unique page titles.
- Unique meta descriptions.
- Canonical tags.
- Dynamic XML sitemaps.
- Sitemap index when scale requires it.
- Robots.txt.
- Proper HTTP status codes.
- Custom 404 pages.
- Redirect management.
- Breadcrumb navigation.
- Internal linking.
- Mobile-first responsive design.
- Optimized Core Web Vitals.
- Image optimization.
- Accessible navigation.
- Pagination handling.
- Duplicate content management.

### Indexation Management

Index eligible public pages with useful content.

Prevent indexing of inappropriate pages, including:

- Admin dashboards.
- Private user dashboards.
- Authentication pages.
- Internal search results.
- Unapproved submissions.
- Unpublished pages.
- Unnecessary filter URL combinations.

Use appropriate authentication and server-side access controls for private pages. Robots.txt is not a security mechanism.

Coupon reveal query parameters must not create duplicate canonical merchant URLs.

Example:

`/store/nike/?offer=abc123`

Canonical destination:

`/store/nike/`

Do not include coupon popup URLs in XML sitemaps.

Do not publish thousands of empty or low-value merchant pages simply to increase indexable URL counts.

### Dynamic Metadata

Store pages should support metadata templates with administrator overrides.

Example title:

Nike Coupon Codes & Promo Codes | WorthACent

Generate accurate meta descriptions based on merchant-specific information and real coupon availability.

Only include verification claims when supported.

### Structured Data

Implement appropriate, valid structured data where applicable:

- Organization.
- WebSite.
- WebPage.
- BreadcrumbList.
- CollectionPage.
- ItemList.
- Article or BlogPosting.
- Offer.
- Product where the page genuinely represents a product.
- Review and AggregateRating where eligible.

Structured data must accurately match visible page content.

Do not create fictional Product markup for merchant coupon directory pages.

Do not assume every schema type is eligible for Google rich results.

FAQPage markup may be considered where suitable, but verify current search engine eligibility and restrictions. Do not promise FAQ rich results.

Validate structured data before production.

### AEO Requirements

- Answer-first content.
- Clear merchant-specific summaries.
- Concise answers to coupon-related questions.
- Accurate discount information.
- Clearly stated restrictions.
- Logical heading hierarchy.
- Accessible FAQ content.
- Descriptive internal links.
- Server-rendered information.

### GEO Requirements

- Clear brand and company identity.
- Transparent affiliate disclosures.
- Documented verification methodology.
- Original research when real data exists.
- Genuine author and analyst information.
- Accurate timestamps.
- Consistent merchant information.
- Trustworthy source references.
- Accessible content for permitted search and AI crawlers.

Do not claim that these practices guarantee inclusion in Google AI Overviews, ChatGPT, Gemini, Perplexity or other AI platforms.

## 25. Performance Requirements

Optimize for fast loading and scalable data access.

Implement:

- Appropriate Server Components.
- Minimal client-side JavaScript.
- Image optimization.
- Font optimization.
- Lazy loading for noncritical content.
- Efficient MongoDB queries.
- Proper database indexes.
- Appropriate pagination.
- Public-page caching.
- Cache invalidation after relevant admin updates.
- Revalidation of merchant and category pages.
- Prevention of duplicate database requests.
- Protection against unbounded queries.

Use Core Web Vitals as measurable performance targets.

Target good thresholds:

- LCP: 2.5 seconds or less.
- INP: 200 milliseconds or less.
- CLS: 0.1 or less.

Measure actual results rather than claiming compliance without testing.

## 26. Responsive Design and Accessibility

The complete website must support:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

Test:

- Header and navigation.
- Search.
- Merchant cards.
- Coupon listings.
- Coupon reveal popups.
- Submission forms.
- Review forms.
- Category filters.
- Charts.
- Tables.
- User dashboards.
- Admin dashboards.

Ensure:

- Keyboard navigation.
- Visible focus indicators.
- Accessible labels.
- Sufficient color contrast.
- Accessible modal behavior.
- Meaningful image alt text.
- Screen reader compatibility.
- No unnecessary horizontal overflow.
- Appropriate mobile touch targets.
- Reduced-motion support where appropriate.

Use WCAG 2.2 AA as the accessibility target.

## 27. Security Requirements

Implement production-level security.

Include:

- Server-side input validation.
- Secure authentication.
- Appropriate password hashing where applicable.
- Secure session cookies.
- Role-based authorization.
- Protection against cross-site scripting.
- Protection against CSRF where applicable.
- MongoDB NoSQL injection prevention.
- Rate limiting.
- Spam protection.
- File upload validation.
- Secure image handling.
- Safe URL validation.
- Protection against open redirects.
- Protection against server-side request forgery.
- Content Security Policy where appropriate.
- Security headers.
- Secret management.
- Safe error handling.
- Administrative audit logs.

Never accept arbitrary redirect destinations directly from user-controlled query parameters.

Resolve redirect destinations from validated database records.

Restrict image uploads by file type and size.

Do not expose stack traces or connection credentials in production responses.

Protect coupon voting and submission endpoints from automated abuse.

Review dependency security before deployment.

## 28. Legal, Privacy and Transparency Pages

Prepare functional pages for:

- About us.
- Contact us.
- Privacy policy.
- Terms and conditions.
- Affiliate disclosure.
- Coupon verification methodology.
- Community guidelines where appropriate.

Legal text must reflect the actual business entity, data collection, affiliate relationships and operating practices.

Ask me for the required business details before finalizing legal pages.

Do not invent a registered business name, address, company history or legal claims.

Use consent management where required by the applicable privacy rules and configured tracking technologies.

## 29. Project Structure

Use a clean, modular structure following current Next.js App Router conventions.

Suggested high-level structure:

```text
worthacent/
  src/
    app/
      (public)/
      (auth)/
      account/
      admin/
      api/
      layout.tsx
      globals.css
      robots.ts
      sitemap.ts
    components/
      layout/
      ui/
      coupons/
      stores/
      deals/
      search/
      reviews/
      forms/
      charts/
      admin/
    features/
      auth/
      coupons/
      stores/
      deals/
      reviews/
      search/
      submissions/
      verification/
    lib/
      db/
      auth/
      seo/
      validation/
      security/
      affiliates/
    services/
    repositories/
    types/
    config/
  public/
  scripts/
  tests/
    unit/
    integration/
    e2e/
  docs/
  .env.example
  .gitignore
  README.md
  package.json
  tsconfig.json
```

This is a proposed structure. Refine it according to the selected dependencies and actual application complexity.

Keep database access, business logic, validation and UI components appropriately separated.

Avoid unnecessary architectural complexity.

## 30. Environment Configuration

Create a documented `.env.example` file containing only placeholders.

Include required variables for:

- MongoDB connection.
- Database name.
- Application base URL.
- Authentication secrets.
- Email service, when approved.
- Image storage, when approved.
- Scheduled job authentication, when required.

Never commit `.env.local` or real secrets to GitHub.

Do not invent API keys or external service credentials.

Clearly explain how to configure each required environment variable.

## 31. Hosting and Deployment

The intended hosting provider is Hostinger, subject to compatibility.

Before selecting deployment architecture, verify:

- Hosting plan.
- Supported Node.js versions.
- Next.js runtime support.
- Server-side rendering.
- Environment variables.
- MongoDB network connectivity.
- Build and runtime limits.
- Persistent file storage availability.
- Scheduled job support.
- Custom domain configuration.
- SSL support.
- Log access.
- Backup and recovery options.

MongoDB can use a managed MongoDB deployment or another approved MongoDB hosting configuration.

Do not assume MongoDB Atlas or any paid external service has already been purchased.

Do not assume Hostinger supports every required background process or storage mechanism.

Provide local development instructions and a verified deployment plan.

Do not deploy to production or modify live DNS without my approval.

## 32. Testing and Quality Assurance

Use suitable testing tools such as Playwright for browser-based end-to-end tests and an appropriate unit/integration testing framework.

Verify package compatibility before installation.

### Coupon Functionality Testing

Test:

- Show Code opens a new tab.
- Original tab redirects to the configured merchant.
- New tab displays the correct coupon.
- Coupon ID resolves correctly.
- Coupon does not copy automatically.
- Manual Copy button works.
- Copy confirmation is accurate.
- Invalid offer IDs are handled.
- Expired coupons are handled.
- Popup blocker fallback works.
- Close button works.
- Escape-key dismissal works.
- Working and failed feedback are recorded correctly.
- Coupon votes are protected against abuse.
- Affiliate redirect validation works.
- Click events do not create fake successful redemptions.

Use controlled test destinations instead of generating unnecessary live affiliate traffic during automated testing.

### Search Testing

Test:

- Merchant search.
- Autocomplete.
- Merchant aliases.
- Domain search.
- Category search.
- Empty input.
- No results.
- Keyboard navigation.
- Special characters.
- Search performance.

### Community Testing

Test:

- Registration.
- Login and logout.
- Email verification where implemented.
- Password recovery.
- Coupon submission.
- Deal submission.
- Review submission.
- File uploads.
- Moderation.
- Approval and rejection.
- Duplicate handling.
- User permissions.

### Admin Testing

Test:

- Store creation.
- Store editing.
- Coupon creation.
- Coupon expiration.
- Deal management.
- Category management.
- Review moderation.
- Affiliate link management.
- SEO settings.
- Bulk imports.
- User roles.
- Unauthorized access prevention.

### SEO Testing

Test:

- Server-rendered public content.
- Dynamic metadata.
- Canonicals.
- Sitemap generation.
- Robots.txt.
- Structured data.
- Redirects.
- HTTP status codes.
- Internal links.
- Mobile usability.
- Duplicate URL handling.
- Private-page indexing prevention.

### Performance and Security Testing

Test:

- Database query performance.
- Loading states.
- Broken links.
- Responsive behavior.
- Rate limiting.
- Authorization.
- Input validation.
- NoSQL injection protection.
- Unsafe redirects.
- File upload security.
- Secret exposure.
- Dependency vulnerabilities.

For each test, record:

- Functionality tested.
- Expected behavior.
- Actual behavior.
- Pass or fail status.
- Evidence.
- Required correction.

Never mark a test as passed if it was not executed.

## 33. Development Phases

Build the project incrementally.

### Phase 1 — Foundation

- Inspect the existing workspace.
- Confirm dependencies and versions.
- Initialize Next.js and TypeScript if needed.
- Configure styling.
- Configure linting.
- Establish project structure.
- Connect MongoDB.
- Create database validation and indexing strategy.
- Prepare environment variables.
- Establish reusable UI components.

### Phase 2 — Branding and Global Layout

- Present branding direction.
- Create global design system.
- Build desktop header.
- Build mobile navigation.
- Build footer.
- Create reusable components.

### Phase 3 — Homepage

- Hero search.
- Merchant cards.
- Featured coupons.
- Category filters.
- Deal sections.
- Community review section.
- Verification information.
- Research section.
- A–Z navigation.

### Phase 4 — Merchant Pages and Coupons

- Dynamic store routes.
- Merchant sidebar.
- Coupon cards.
- Coupon filtering.
- Coupon reveal modal.
- Two-tab functionality.
- Manual copying.
- Affiliate redirects.

### Phase 5 — Directory and Search

- Store directory.
- A–Z directory.
- Categories.
- Subcategories.
- Global search.
- Autocomplete.
- Search results.

### Phase 6 — Deals and Seasonal Pages

- Deals directory.
- Individual deal pages.
- Deal filtering.
- Holiday pages.
- Special discount pages.

### Phase 7 — Authentication and Community

- Authentication.
- User dashboard.
- Coupon submission.
- Deal submission.
- Reviews.
- Saved items.
- Moderation workflow.

### Phase 8 — Administration

- Admin dashboard.
- Store management.
- Coupon management.
- Deal management.
- Review management.
- Category management.
- Affiliate management.
- Content management.
- SEO settings.
- Bulk imports.
- Audit logs.

### Phase 9 — Verification and Analytics

- Verification records.
- Working and failed feedback.
- Recent activity.
- Actual coupon statistics.
- Historical analytics when data exists.

### Phase 10 — SEO and Optimization

- Complete technical SEO validation.
- Metadata.
- Sitemaps.
- Structured data.
- Performance optimization.
- Accessibility.

SEO requirements must also be implemented during earlier phases.

### Phase 11 — Final Testing

- Functional testing.
- Browser compatibility testing.
- Responsive testing.
- Security testing.
- Performance testing.
- Database integrity testing.
- Fix identified issues.

### Phase 12 — Deployment

- Production environment configuration.
- MongoDB connectivity.
- Hosting compatibility validation.
- Production build.
- Backup strategy.
- Domain connection after approval.
- SSL validation.
- Post-deployment testing.

## 34. Advanced Features — Do Not Implement Without Approval

The following features are potential future enhancements, not confirmed launch requirements:

- Automated coupon cart testing.
- Browser extension.
- Mobile application.
- Cashback.
- Shopping rewards.
- Contributor leaderboard.
- Advanced coupon health algorithms.
- Automated affiliate network integrations.
- Automated merchant data extraction.
- Newsletter automation.
- Real-time push notifications.
- Advertising placements.
- Advanced merchant analytics.

Do not implement fake versions of these features.

Design the architecture so that approved future enhancements can be added without rebuilding the entire platform.

## 35. Outstanding Decisions

The following items require confirmation before their final implementation:

- Final logo, brand colors and typography.
- Target markets and currencies.
- Authentication provider.
- Guest submission permissions.
- Email service.
- Image storage service.
- MongoDB deployment configuration.
- Hosting plan.
- Affiliate network requirements.
- Merchant and coupon data sources.
- Coupon verification methodology.
- Coupon health score calculation.
- Community moderation rules.
- Exact competitor interactions that remain untested.
- Legal business information.

Do not silently decide material business requirements.

For ordinary technical implementation choices, document your decision and reasoning.

## 36. Documentation Requirements

Maintain the following files as appropriate:

- `README.md`
- `docs/PROJECT_REQUIREMENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE_SCHEMA.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/API_DOCUMENTATION.md`
- `docs/SEO_REQUIREMENTS.md`
- `docs/TESTING_REPORT.md`
- `docs/DEPLOYMENT_GUIDE.md`
- `docs/DEVELOPMENT_PROGRESS.md`
- `docs/DECISIONS.md`

Record confirmed requirements, proposed features, outstanding decisions and completed tests separately.

## 37. Definition of Done

A functionality is considered complete only when:

- The implementation exists.
- The interface is connected to real functionality.
- Input validation is implemented.
- Database integration works where required.
- Authorization is enforced.
- Loading states are handled.
- Empty states are handled.
- Error states are handled.
- Responsive behavior has been checked.
- Relevant tests have been executed.
- SEO requirements have been met where applicable.
- Documentation has been updated.

A visually complete frontend alone is not a completed feature.

## 38. Initial Instructions — Start Here

Before writing application code:

1. Inspect the existing VS Code workspace.
2. Determine whether this is an empty or existing project.
3. Inspect existing configuration and installed packages.
4. Verify compatible Next.js, TypeScript, React, Tailwind CSS and MongoDB driver versions using official documentation.
5. Review this entire requirements document.
6. Separate confirmed requirements from proposed requirements.
7. Identify outstanding decisions that block implementation.
8. Present the recommended technical architecture.
9. Present the proposed directory structure.
10. Present the MongoDB collection and indexing strategy.
11. Create a development checklist.
12. Identify the required credentials and external services without inventing them.

Do not immediately generate hundreds of files or attempt to implement the entire website in one uncontrolled operation.

Once the foundation is approved, implement Phase 1 first.

At the end of each phase:

- Run linting.
- Run TypeScript checks.
- Run applicable automated tests.
- Run the production build where practical.
- Report actual results.
- Report unresolved issues.
- List files created or modified.
- Update the development documentation.

Request approval before making irreversible changes, deploying to production, introducing paid services or finalizing unresolved business requirements.

Continue working incrementally until WorthACent is a complete, secure, maintainable, responsive and genuinely functional coupon and shopping deals platform.

**Final instruction: Never assume, never fabricate, and never claim that something works until it has been properly tested.**
