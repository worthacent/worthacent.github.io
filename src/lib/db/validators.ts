import "server-only";
import type { Document } from "mongodb";
import type { CollectionName } from "@/lib/db/collections";
import { PUBLICATION_STATUSES } from "@/lib/db/model-helpers";
import { SUPPORTED_CURRENCIES } from "@/config/market";
import {
  APPLIES_TO,
  COUPON_SOURCES,
  OFFER_TYPES,
  STACKING,
  STORED_VERIFICATION_STATUSES,
} from "@/features/coupons/model";
import { MAX_REVIEW_EDITS, REVIEW_STATUSES } from "@/features/reviews/model";
import { SAVED_KINDS } from "@/features/saved/model";
import { NOTIFICATION_TYPES } from "@/features/notifications/model";
import { ROLES } from "@/lib/auth/roles";
import {
  EVIDENCE_STATUSES,
  VERIFICATION_RESULTS,
  VERIFICATION_SOURCES,
  VOTE_VALUES,
} from "@/features/verification/model";
import { CLICK_TYPES, DESTINATION_KINDS } from "@/features/clicks/model";
import { DAILY_METRICS, DAY_PATTERN } from "@/features/analytics/model";
import {
  SUBMISSION_STATUSES,
  SUBMISSION_TYPES,
} from "@/features/submissions/model";
import { SUSPENSION_REASON_MAX, USER_STATUSES } from "@/features/users/model";
import {
  REVIEW_REPORT_NOTE_MAX,
  REVIEW_REPORT_REASONS,
  REVIEW_REPORT_STATUSES,
} from "@/features/review-reports/model";
import {
  AUDIENCES,
  MAX_OCCASIONS,
  OCCASION_SLUGS,
} from "@/features/occasions/model";
import {
  MEDIA_ALT_MAX,
  MEDIA_ATTRIBUTION_MAX,
  MEDIA_FILENAME_MAX,
  MEDIA_INPUT_TYPES,
  MEDIA_KINDS,
  MEDIA_RIGHTS_BASES,
  MEDIA_RIGHTS_NOTE_MAX,
  MEDIA_STATUSES,
  MEDIA_TITLE_MAX,
} from "@/features/media/model";
import {
  ARTICLE_BODY_MAX,
  ARTICLE_EXCERPT_MAX,
  ARTICLE_KINDS,
  ARTICLE_MAX_AUTHORS,
  ARTICLE_MAX_SOURCES,
  ARTICLE_TITLE_MAX,
  AUTHOR_BIO_MAX,
  AUTHOR_MAX_LINKS,
  AUTHOR_NAME_MAX,
  AUTHOR_TITLE_MAX,
  CONSENT_NOTE_MAX,
  CONSENT_NOTE_MIN,
  CONTENT_STATUSES,
  LINK_LABEL_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_PAGE_KEYS,
  SEO_TITLE_MAX,
  SOURCE_LABEL_MAX,
  SOURCE_URL_MAX,
} from "@/features/content/limits";

/**
 * Collection-level `$jsonSchema` validators, the second validation layer after
 * Zod (DECISIONS.md D-003). They enforce required fields, BSON types, enums
 * and bounds, so a bug or a manual write cannot store a structurally invalid
 * document. Detailed rules (URL safety, cross-field checks) live in Zod.
 * Enums are imported from the Zod models so both layers share one list.
 *
 * Extra fields are allowed at the top level for forward compatibility. Zod's
 * `.strict()` rejects unknown fields on the application path.
 */

const oid = { bsonType: "objectId" };
const date = { bsonType: "date" };
const bool = { bsonType: "bool" };
const userRef = { bsonType: ["objectId", "string"] };
const int = (minimum?: number, maximum?: number) => ({
  bsonType: ["int", "long"],
  ...(minimum !== undefined ? { minimum } : {}),
  ...(maximum !== undefined ? { maximum } : {}),
});
const num = (minimum?: number, maximum?: number) => ({
  bsonType: ["int", "long", "double", "decimal"],
  ...(minimum !== undefined ? { minimum } : {}),
  ...(maximum !== undefined ? { maximum } : {}),
});
const str = (maxLength: number, minLength = 0) => ({
  bsonType: "string",
  minLength,
  maxLength,
});
const strEnum = (values: readonly string[]) => ({
  bsonType: "string",
  enum: [...values],
});
const pattern = (p: RegExp, maxLength = 200) => ({
  bsonType: "string",
  pattern: p.source,
  maxLength,
});
const arr = (items: Document, maxItems: number) => ({
  bsonType: "array",
  items,
  maxItems,
});
const obj = (
  required: string[],
  properties: Record<string, Document>,
  additionalProperties = true,
) => ({
  bsonType: "object",
  ...(required.length ? { required } : {}),
  properties,
  ...(additionalProperties ? {} : { additionalProperties: false }),
});

/** Adds a cross-field rule (anyOf) to an object schema. */
const withRule = (schema: Document, rule: Document) => ({ ...schema, ...rule });
const NOT_PUBLISHED = {
  properties: { status: { enum: ["draft", "archived"] } },
};

const publicId = pattern(/^[0-9A-Za-z]{12}$/, 12);
const slug = pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 100);
const httpsUrl = pattern(/^https:\/\//, 2048);
const publication = strEnum(PUBLICATION_STATUSES);
const currency = strEnum(SUPPORTED_CURRENCIES);
const money = obj(["amountMinor", "currency"], {
  amountMinor: int(0),
  currency,
});
const seo = obj([], {
  title: str(70),
  description: str(170),
  canonicalPath: pattern(/^\//, 300),
  noindex: bool,
});
const internalPath = pattern(/^\/(?!\/)/, 300);

export const VALIDATORS: Record<CollectionName, Document> = {
  stores: obj(
    [
      "publicId",
      "name",
      "slug",
      "websiteUrl",
      "categoryIds",
      "aliases",
      "searchKeys",
      "directoryBucket",
      "status",
      "featuredOnHome",
      "stats",
      "createdAt",
      "updatedAt",
    ],
    {
      publicId,
      name: str(120, 1),
      slug,
      domain: str(253, 3),
      websiteUrl: httpsUrl,
      affiliateLinkId: oid,
      logoMediaId: oid,
      logoUrl: httpsUrl,
      description: str(5000),
      categoryIds: arr(oid, 20),
      aliases: arr(str(120, 1), 30),
      searchKeys: arr(str(160, 1), 100),
      directoryBucket: pattern(/^(?:[a-z]|0-9)$/, 3),
      policies: obj([], {
        shipping: str(2000),
        returns: str(2000),
        payment: str(2000),
        verifiedAt: date,
      }),
      seo,
      status: publication,
      featuredOnHome: bool,
      featuredOrder: int(0, 10_000),
      stats: obj(
        ["activeCoupons", "verifiedCoupons", "activeDeals", "ratingCount"],
        {
          activeCoupons: int(0),
          verifiedCoupons: int(0),
          activeDeals: int(0),
          ratingCount: int(0),
          ratingAvg: num(1, 5),
          lastVerifiedAt: date,
          computedAt: date,
        },
      ),
      createdAt: date,
      updatedAt: date,
    },
  ),

  categories: obj(
    ["name", "slug", "order", "status", "createdAt", "updatedAt"],
    {
      name: str(80, 1),
      slug,
      parentId: oid,
      description: str(2000),
      icon: str(50),
      imageMediaId: oid,
      order: int(0, 10_000),
      status: publication,
      seo,
      createdAt: date,
      updatedAt: date,
    },
  ),

  coupons: obj(
    [
      "offerId",
      "storeId",
      "offerType",
      "title",
      "appliesTo",
      "stacking",
      "status",
      "verification",
      "featured",
      "staffPick",
      "source",
      "createdAt",
      "updatedAt",
    ],
    {
      offerId: publicId,
      storeId: oid,
      code: str(64, 1),
      codeNormalized: str(64, 1),
      offerType: strEnum(OFFER_TYPES),
      title: str(100, 1),
      description: str(2000),
      discount: obj(["unit"], {
        unit: strEnum(["percent", "amount"]),
        value: num(0, 100),
        amountMinor: int(1),
        currency,
      }),
      minSpend: money,
      restrictions: str(2000),
      eligibility: str(1000),
      occasions: arr(strEnum(OCCASION_SLUGS), MAX_OCCASIONS),
      audiences: arr(strEnum(AUDIENCES), AUDIENCES.length),
      products: str(1000),
      appliesTo: strEnum(APPLIES_TO),
      stacking: strEnum(STACKING),
      affiliateLinkId: oid,
      destinationUrl: httpsUrl,
      startsAt: date,
      expiresAt: date,
      status: publication,
      verification: obj(["status", "successCount", "failureCount"], {
        status: strEnum(STORED_VERIFICATION_STATUSES),
        successCount: int(0),
        failureCount: int(0),
        lastVerifiedAt: date,
        lastSuccessAt: date,
        lastFailureAt: date,
      }),
      featured: bool,
      staffPick: bool,
      source: strEnum(COUPON_SOURCES),
      submissionId: oid,
      createdBy: userRef,
      createdAt: date,
      updatedAt: date,
    },
  ),

  deals: obj(
    [
      "publicId",
      "slug",
      "storeId",
      "categoryIds",
      "productName",
      "title",
      "images",
      "destinationUrl",
      "labels",
      "status",
      "featured",
      "createdAt",
      "updatedAt",
    ],
    {
      publicId,
      slug,
      storeId: oid,
      categoryIds: arr(oid, 10),
      productName: str(200, 1),
      title: str(150, 1),
      description: str(5000),
      reasons: str(2000),
      images: arr(
        obj(["alt"], { mediaId: oid, url: httpsUrl, alt: str(200, 1) }),
        10,
      ),
      price: obj(["currency"], {
        originalMinor: int(0),
        saleMinor: int(0),
        currency,
      }),
      discountPercent: int(1, 99),
      couponId: oid,
      destinationUrl: httpsUrl,
      affiliateLinkId: oid,
      labels: arr(str(40, 1), 20),
      occasions: arr(strEnum(OCCASION_SLUGS), MAX_OCCASIONS),
      audiences: arr(strEnum(AUDIENCES), AUDIENCES.length),
      startsAt: date,
      expiresAt: date,
      status: publication,
      featured: bool,
      submissionId: oid,
      createdBy: userRef,
      createdAt: date,
      updatedAt: date,
    },
  ),

  reviews: obj(
    [
      "storeId",
      "userId",
      "rating",
      "title",
      "body",
      "status",
      "reportCount",
      "createdAt",
      "updatedAt",
    ],
    {
      storeId: oid,
      userId: userRef,
      rating: int(1, 5),
      title: str(120, 1),
      body: str(5000, 1),
      status: strEnum(REVIEW_STATUSES),
      evidenceMediaId: oid,
      helpfulUp: int(0),
      helpfulDown: int(0),
      reportCount: int(0),
      authorName: str(60, 1),
      editCount: int(0, MAX_REVIEW_EDITS),
      moderatedBy: userRef,
      moderatedAt: date,
      moderationNotes: str(2000),
      createdAt: date,
      updatedAt: date,
    },
  ),

  coupon_verifications: obj(
    [
      "couponId",
      "storeId",
      "source",
      "result",
      "evidenceStatus",
      "verifiedAt",
      "createdAt",
    ],
    {
      couponId: oid,
      storeId: oid,
      source: strEnum(VERIFICATION_SOURCES),
      result: strEnum(VERIFICATION_RESULTS),
      evidenceMediaId: oid,
      evidenceStatus: strEnum(EVIDENCE_STATUSES),
      actorId: userRef,
      verifiedAt: date,
      details: str(2000),
      createdAt: date,
    },
  ),

  coupon_votes: obj(
    ["couponId", "voterKey", "vote", "flagged", "createdAt", "updatedAt"],
    {
      couponId: oid,
      voterKey: pattern(/^(?:u:[A-Za-z0-9_-]{1,64}|a:[A-Za-z0-9_-]{43})$/, 66),
      vote: strEnum(VOTE_VALUES),
      flagged: bool,
      createdAt: date,
      updatedAt: date,
    },
  ),

  click_events: obj(
    ["type", "storeId", "destinationKind", "createdAt"],
    {
      _id: oid,
      type: strEnum(CLICK_TYPES),
      storeId: oid,
      couponId: oid,
      dealId: oid,
      affiliateLinkId: oid,
      destinationKind: strEnum(DESTINATION_KINDS),
      dedupeKey: pattern(/^[A-Za-z0-9_-]{43}$/, 43),
      createdAt: date,
    },
    // Closed schema: guarantees no IP address, user-agent or other personal
    // field can be added to click analytics by mistake.
    false,
  ),

  // Phase 9 (D-082): aggregate counts only. Closed schema, like click_events: no
  // visitor, session, user or address field can be added.
  daily_statistics: obj(
    ["day", "metric", "value", "computedAt"],
    {
      _id: oid,
      day: pattern(DAY_PATTERN, 10),
      metric: strEnum(DAILY_METRICS),
      storeId: oid,
      value: int(0),
      computedAt: date,
    },
    false,
  ),

  affiliate_links: obj(
    ["storeId", "network", "url", "active", "createdAt", "updatedAt"],
    {
      storeId: oid,
      couponId: oid,
      dealId: oid,
      network: str(60, 1),
      url: httpsUrl,
      active: bool,
      campaign: str(120),
      notes: str(1000),
      createdAt: date,
      updatedAt: date,
    },
  ),

  submissions: obj(["type", "payload", "status", "createdAt", "updatedAt"], {
    type: strEnum(SUBMISSION_TYPES),
    submitterId: userRef,
    payload: { bsonType: "object" },
    storeId: oid,
    dedupeKey: str(200, 1),
    duplicateOfId: oid,
    spamSignals: { bsonType: "object" },
    status: strEnum(SUBMISSION_STATUSES),
    moderatorId: userRef,
    moderatedAt: date,
    moderationNotes: str(2000),
    resultId: oid,
    createdAt: date,
    updatedAt: date,
  }),

  settings: obj(["_id", "value", "createdAt", "updatedAt"], {
    _id: pattern(/^[a-z0-9_]{1,64}$/, 64),
    value: { bsonType: "object" },
    createdAt: date,
    updatedAt: date,
  }),

  rate_limits: obj(["_id", "count", "expiresAt"], {
    _id: str(200, 1),
    count: int(0),
    expiresAt: date,
  }),

  audit_logs: obj(["actorId", "action", "entity", "entityId", "createdAt"], {
    actorId: userRef,
    action: pattern(/^[a-z0-9_.]{1,80}$/, 80),
    entity: pattern(/^[a-z0-9_]{1,40}$/, 40),
    entityId: str(64, 1),
    before: { bsonType: "object" },
    after: { bsonType: "object" },
    createdAt: date,
  }),

  redirects: obj(
    ["fromPath", "toPath", "statusCode", "active", "createdAt", "updatedAt"],
    {
      fromPath: internalPath,
      toPath: internalPath,
      statusCode: { enum: [301, 308] },
      active: bool,
      createdAt: date,
      updatedAt: date,
    },
  ),

  // ── Phase 7 (D-071). Better Auth writes users, sessions, accounts and
  // verifications; these validators are the database-level guard on its output.
  users: obj(["name", "email", "emailVerified", "createdAt", "updatedAt"], {
    name: str(60, 1),
    // Better Auth stores emails lower-cased.
    email: {
      bsonType: "string",
      minLength: 3,
      maxLength: 254,
      pattern: "^[^A-Z\\s@]+@[^A-Z\\s@]+$",
    },
    emailVerified: bool,
    image: { bsonType: ["string", "null"], maxLength: 2048 },
    role: strEnum(ROLES),
    // Phase 8 (D-074): set only by the two-factor plugin after a verified code.
    twoFactorEnabled: bool,
    // Phase 8C (D-079): suspension, written only by staff actions.
    status: strEnum(USER_STATUSES),
    suspendedAt: { bsonType: ["date", "null"] },
    suspendedBy: { bsonType: ["objectId", "null"] },
    suspensionReason: {
      bsonType: ["string", "null"],
      maxLength: SUSPENSION_REASON_MAX,
    },
    createdAt: date,
    updatedAt: date,
  }),

  sessions: obj(["userId", "token", "expiresAt", "createdAt", "updatedAt"], {
    userId: oid,
    token: str(200, 16),
    expiresAt: date,
    // Privacy guarantee at the database level: no IP address can be stored.
    ipAddress: { bsonType: ["string", "null"], maxLength: 0 },
    userAgent: { bsonType: ["string", "null"], maxLength: 40 },
    createdAt: date,
    updatedAt: date,
  }),

  accounts: obj(
    ["userId", "accountId", "providerId", "createdAt", "updatedAt"],
    {
      userId: oid,
      accountId: str(200, 1),
      providerId: str(60, 1),
      password: { bsonType: ["string", "null"], maxLength: 512 },
      createdAt: date,
      updatedAt: date,
    },
  ),

  verifications: obj(
    ["identifier", "value", "expiresAt", "createdAt", "updatedAt"],
    {
      identifier: str(512, 1),
      value: str(2048, 1),
      expiresAt: date,
      createdAt: date,
      updatedAt: date,
    },
  ),

  // ── Phase 8 (D-074). Written only by the Better Auth two-factor plugin.
  // The secret and recovery codes are encrypted with the auth secret.
  two_factors: obj(["userId", "secret", "backupCodes"], {
    userId: oid,
    secret: str(1024, 1),
    backupCodes: str(4096, 1),
    verified: bool,
    failedVerificationCount: num(0),
    lockedUntil: { bsonType: ["date", "null"] },
  }),

  // ── Phase 8C (D-079). Member reports about published reviews.
  review_reports: obj(
    [
      "_id",
      "reviewId",
      "storeId",
      "reporterId",
      "reason",
      "status",
      "createdAt",
    ],
    {
      _id: oid,
      reviewId: oid,
      storeId: oid,
      reporterId: oid,
      reason: strEnum(REVIEW_REPORT_REASONS),
      note: str(REVIEW_REPORT_NOTE_MAX),
      status: strEnum(REVIEW_REPORT_STATUSES),
      resolvedBy: oid,
      resolvedAt: date,
      createdAt: date,
    },
    false,
  ),

  // ── Phase 8D (D-080): media library. Bytes live in the GridFS bucket below. ──
  media: obj(
    [
      "_id",
      "publicId",
      "kind",
      "status",
      "title",
      "alt",
      "rights",
      "original",
      "file",
      "thumb",
      "storage",
      "contentHash",
      "uploadedBy",
      "createdAt",
      "updatedAt",
    ],
    {
      _id: oid,
      publicId,
      kind: strEnum(MEDIA_KINDS),
      status: strEnum([...MEDIA_STATUSES, "deleting"]),
      title: str(MEDIA_TITLE_MAX, 1),
      alt: str(MEDIA_ALT_MAX, 1),
      attribution: str(MEDIA_ATTRIBUTION_MAX, 1),
      rights: obj(
        ["basis", "confirmedBy", "confirmedAt"],
        {
          basis: strEnum(MEDIA_RIGHTS_BASES),
          note: str(MEDIA_RIGHTS_NOTE_MAX, 1),
          confirmedBy: oid,
          confirmedAt: date,
        },
        false,
      ),
      original: obj(
        ["name", "type", "bytes", "width", "height"],
        {
          name: str(MEDIA_FILENAME_MAX, 1),
          type: strEnum(MEDIA_INPUT_TYPES),
          bytes: int(1),
          width: int(1),
          height: int(1),
        },
        false,
      ),
      file: obj(
        ["type", "bytes", "width", "height"],
        {
          type: strEnum(["image/webp"]),
          bytes: int(1, 1_048_576),
          width: int(1),
          height: int(1),
        },
        false,
      ),
      thumb: obj(
        ["type", "bytes", "width", "height"],
        {
          type: strEnum(["image/webp"]),
          bytes: int(1, 1_048_576),
          width: int(1),
          height: int(1),
        },
        false,
      ),
      storage: obj(
        ["provider", "key"],
        { provider: strEnum(["gridfs"]), key: pattern(/^[0-9a-f]{32}$/, 32) },
        false,
      ),
      contentHash: pattern(/^[0-9a-f]{64}$/, 64),
      uploadedBy: oid,
      publishedAt: date,
      publishedBy: oid,
      createdAt: date,
      updatedAt: date,
    },
    false,
  ),
  "media_files.files": obj(
    ["_id", "length", "chunkSize", "uploadDate", "filename"],
    {
      _id: oid,
      length: {
        bsonType: ["int", "long", "double"],
        minimum: 0,
        maximum: 1_048_576,
      },
      chunkSize: { bsonType: ["int", "long", "double"] },
      uploadDate: date,
      filename: pattern(/^[0-9a-f]{32}\/(full|thumb)\.webp$/, 50),
      metadata: obj([], { contentType: strEnum(["image/webp"]) }, false),
    },
  ),
  "media_files.chunks": obj(["_id", "files_id", "n", "data"], {
    _id: oid,
    files_id: oid,
    n: { bsonType: ["int", "long", "double"], minimum: 0 },
    data: { bsonType: "binData" },
  }),

  // Phase 8E (D-081). A second line of defence behind the app's rules (D-047):
  // a published profile has recorded consent; a published article has an author,
  // a summary and a publication date.
  authors: withRule(
    obj(
      [
        "_id",
        "slug",
        "name",
        "bio",
        "links",
        "status",
        "createdBy",
        "createdAt",
        "updatedAt",
      ],
      {
        _id: oid,
        slug,
        name: str(AUTHOR_NAME_MAX, 1),
        jobTitle: str(AUTHOR_TITLE_MAX, 1),
        bio: str(AUTHOR_BIO_MAX),
        photoMediaId: oid,
        links: arr(
          obj(
            ["label", "url"],
            {
              label: str(LINK_LABEL_MAX, 1),
              url: pattern(/^https:\/\//, SOURCE_URL_MAX),
            },
            false,
          ),
          AUTHOR_MAX_LINKS,
        ),
        status: strEnum(CONTENT_STATUSES),
        consent: obj(
          ["confirmedBy", "confirmedAt", "note"],
          {
            confirmedBy: oid,
            confirmedAt: date,
            note: str(CONSENT_NOTE_MAX, CONSENT_NOTE_MIN),
          },
          false,
        ),
        createdBy: oid,
        createdAt: date,
        updatedAt: date,
      },
      false,
    ),
    { anyOf: [NOT_PUBLISHED, { required: ["consent"] }] },
  ),
  articles: withRule(
    obj(
      [
        "_id",
        "slug",
        "kind",
        "title",
        "excerpt",
        "body",
        "authorIds",
        "featured",
        "status",
        "contentUpdatedAt",
        "sources",
        "createdBy",
        "createdAt",
        "updatedAt",
      ],
      {
        _id: oid,
        slug,
        kind: strEnum(ARTICLE_KINDS),
        title: str(ARTICLE_TITLE_MAX, 1),
        excerpt: str(ARTICLE_EXCERPT_MAX),
        body: str(ARTICLE_BODY_MAX),
        authorIds: arr(oid, ARTICLE_MAX_AUTHORS),
        featuredMediaId: oid,
        featured: bool,
        status: strEnum(CONTENT_STATUSES),
        publishedAt: date,
        contentUpdatedAt: date,
        sources: arr(
          obj(
            ["label", "url"],
            {
              label: str(SOURCE_LABEL_MAX, 1),
              url: pattern(/^https:\/\//, SOURCE_URL_MAX),
            },
            false,
          ),
          ARTICLE_MAX_SOURCES,
        ),
        seo: obj(
          [],
          {
            title: str(SEO_TITLE_MAX),
            description: str(SEO_DESCRIPTION_MAX),
            noindex: bool,
          },
          false,
        ),
        createdBy: oid,
        createdAt: date,
        updatedAt: date,
      },
      false,
    ),
    {
      anyOf: [
        NOT_PUBLISHED,
        {
          required: ["publishedAt"],
          properties: {
            authorIds: { bsonType: "array", minItems: 1 },
            excerpt: { bsonType: "string", minLength: 1 },
          },
        },
      ],
    },
  ),
  seo_metadata: obj(
    ["_id", "noindex", "sitemap", "updatedBy", "createdAt", "updatedAt"],
    {
      _id: strEnum(SEO_PAGE_KEYS),
      title: str(SEO_TITLE_MAX, 1),
      description: str(SEO_DESCRIPTION_MAX, 1),
      canonicalPath: pattern(/^\/(?!\/)/, 300),
      socialImageMediaId: oid,
      noindex: bool,
      sitemap: bool,
      updatedBy: oid,
      createdAt: date,
      updatedAt: date,
    },
    false,
  ),

  saved_items: obj(
    ["_id", "userId", "kind", "targetId", "createdAt"],
    {
      _id: oid,
      userId: oid,
      kind: strEnum(SAVED_KINDS),
      targetId: oid,
      createdAt: date,
    },
    false,
  ),

  notifications: obj(
    ["_id", "userId", "type", "title", "createdAt"],
    {
      _id: oid,
      userId: oid,
      type: strEnum(NOTIFICATION_TYPES),
      title: str(160, 1),
      body: str(1000),
      href: internalPath,
      readAt: date,
      createdAt: date,
    },
    false,
  ),
};
