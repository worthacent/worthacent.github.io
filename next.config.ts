import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { APPROVED_IMAGE_HOSTS } from "./src/config/images";

/**
 * Baseline security headers for every response.
 * A Content-Security-Policy is deliberately not set yet. It will be added once
 * the page scripts are known (Phase 2+), following the bundled
 * `guides/content-security-policy.md`.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

/** Personal pages (D-071). One-time links put their token in the URL fragment, which is never sent. */
const PRIVATE_PAGE_SOURCES = [
  "/login/",
  "/login/two-factor/",
  "/register/",
  "/forgot-password/",
  "/reset-password/",
  "/verify-email/",
  "/account/:path*",
  "/admin/:path*",
  "/submit-coupon/",
  "/submit-deal/",
  "/submit-review/",
];
const privatePageHeaders = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const baseConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Media uploads (D-080) send images of up to 5 MB through a Server Action
    // (default limit 1 MB). The action checks the size again before decoding.
    serverActions: { bodySizeLimit: "6mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Every page URL ends in "/" (DECISIONS.md D-005).
  trailingSlash: true,
  poweredByHeader: false,
  // External images only from owner-approved hosts (P3-6). Empty until approved.
  images: {
    remotePatterns: APPROVED_IMAGE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname, pathname: "/**" })),
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Account, submission and moderation pages are personal: never cached, never indexed (D-071).
      ...PRIVATE_PAGE_SOURCES.map((source) => ({ source, headers: privatePageHeaders })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

/**
 * Files named `page.dev.tsx` (the component showcase, D-032) are routes ONLY
 * under `next dev`. Production builds never see them, so the showcase and its
 * sample data are not compiled into the production app at all.
 */
const PROD_PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"];
const DEV_PAGE_EXTENSIONS = ["dev.tsx", ...PROD_PAGE_EXTENSIONS];

/**
 * Development only: the browser tests start their own `next dev` with
 * NEXT_DEV_DIST_DIR=.next-e2e, a separate build folder (and lock), so they can
 * run while the owner's own `next dev` uses .next. Production builds always use .next.
 */
const devDistDir = process.env.NEXT_DEV_DIST_DIR;

export default function nextConfig(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    ...baseConfig,
    pageExtensions: dev ? DEV_PAGE_EXTENSIONS : PROD_PAGE_EXTENSIONS,
    ...(dev && devDistDir && /^\.next-[a-z0-9-]+$/.test(devDistDir) ? { distDir: devDistDir } : {}),
  };
}
