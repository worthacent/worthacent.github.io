import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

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

const baseConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Every page URL ends in "/" (DECISIONS.md D-005).
  trailingSlash: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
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

export default function nextConfig(phase: string): NextConfig {
  return {
    ...baseConfig,
    pageExtensions: phase === PHASE_DEVELOPMENT_SERVER ? DEV_PAGE_EXTENSIONS : PROD_PAGE_EXTENSIONS,
  };
}
