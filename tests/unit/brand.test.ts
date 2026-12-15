import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_ICONS, BRAND_LOGO, BRAND_OG_IMAGE, BRAND_ORGANIZATION_LOGO, brandIdentity, defaultOpenGraph, defaultTwitter } from "@/config/brand";
import { homeJsonLd } from "@/features/home/jsonld";

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, "public");
const PACK = path.join(ROOT, "worth-a-cent-brand-pack");

/** Width and height from a PNG's IHDR chunk; throws if the file is not a PNG. */
function pngSize(file: string) {
  const b = readFileSync(file);
  expect(b.subarray(0, 8).toString("hex"), `${file} is a PNG`).toBe("89504e470d0a1a0a");
  expect(b.toString("ascii", 12, 16)).toBe("IHDR");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25] };
}

const served = (url: string) => path.join(PUBLIC, ...url.split("/").filter(Boolean));
/** Every served brand file maps to one supplied file (favicon.ico lives at the root). */
const sourceOf = (url: string) => (url === "/favicon.ico" ? path.join(PACK, "favicons", "favicon.ico") : path.join(PACK, ...url.replace(/^\/brand\//, "").split("/")));

const ALL_URLS = [
  ...BRAND_LOGO.light.map((f) => f.src),
  ...BRAND_LOGO.dark.map((f) => f.src),
  BRAND_ICONS.ico,
  ...BRAND_ICONS.png.map((i) => i.url),
  ...BRAND_ICONS.apple.map((i) => i.url),
  BRAND_OG_IMAGE.url,
  BRAND_ORGANIZATION_LOGO.url,
];

describe("official brand assets (D-056)", () => {
  it("every configured URL is a file in public/, byte-identical to the supplied brand pack", () => {
    for (const url of ALL_URLS) {
      expect(existsSync(served(url)), url).toBe(true);
      expect(readFileSync(served(url)).equals(readFileSync(sourceOf(url))), `${url} unchanged`).toBe(true);
    }
  });

  it("public/ holds only the configured brand files (no unused or duplicate assets)", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : [path.join(d, n)]));
    const files = walk(PUBLIC).map((f) => "/" + path.relative(PUBLIC, f).split(path.sep).join("/"));
    expect(files.sort()).toEqual([...new Set(ALL_URLS)].sort());
  });

  it("horizontal logos are 4:1 PNGs with transparency, at the declared widths", () => {
    for (const f of [...BRAND_LOGO.light, ...BRAND_LOGO.dark]) {
      const s = pngSize(served(f.src));
      expect(s).toMatchObject({ width: f.width, height: f.width / BRAND_LOGO.aspect, colorType: 6 });
    }
  });

  it("favicons, touch icons, sharing image and organization logo have the declared sizes", () => {
    for (const i of [...BRAND_ICONS.png, ...BRAND_ICONS.apple]) expect(pngSize(served(i.url))).toMatchObject({ width: i.size, height: i.size });
    expect(pngSize(served(BRAND_OG_IMAGE.url))).toMatchObject({ width: 1200, height: 630 });
    expect(pngSize(served(BRAND_ORGANIZATION_LOGO.url))).toMatchObject({ width: 512, height: 512 });
    // A square favicon larger than 48×48 for Google Search.
    expect(BRAND_ICONS.png.some((i) => i.size > 48)).toBe(true);
  });

  it("favicon.ico is a real multi-size ICO, not a renamed PNG", () => {
    const b = readFileSync(served(BRAND_ICONS.ico));
    expect(b.readUInt16LE(0)).toBe(0);
    expect(b.readUInt16LE(2)).toBe(1);
    const sizes = Array.from({ length: b.readUInt16LE(4) }, (_, i) => b[6 + i * 16] || 256);
    expect(sizes).toEqual([16, 24, 32, 48, 64, 128, 256]);
  });

  it("the default sharing image is declared for Open Graph and X with size, type and alt", () => {
    expect(defaultOpenGraph.images[0]).toEqual({ url: "/brand/social/og-image-1200x630.png", width: 1200, height: 630, type: "image/png", alt: "WorthACent logo" });
    expect(defaultTwitter.card).toBe("summary_large_image");
    expect(defaultTwitter.images[0]?.url).toBe(BRAND_OG_IMAGE.url);
  });
});

describe("brand identity for structured data", () => {
  it("uses the approved domain, stable @ids and the 512×512 logo as an absolute URL", () => {
    expect(brandIdentity()).toEqual({
      name: "WorthACent",
      url: "https://worthacent.com/",
      organizationId: "https://worthacent.com/#organization",
      websiteId: "https://worthacent.com/#website",
      logo: { url: "https://worthacent.com/brand/seo/organization-logo-512x512.png", width: 512, height: 512 },
    });
  });

  it("the homepage reuses it: one Organization, referenced by the WebSite, with no invented details", () => {
    const [org, site] = homeJsonLd({ siteUrl: "https://worthacent.com", searchAvailable: false, linkedStores: [] }) as Record<string, unknown>[];
    expect(org).toMatchObject({
      "@type": "Organization",
      "@id": "https://worthacent.com/#organization",
      url: "https://worthacent.com/",
      logo: { "@type": "ImageObject", url: "https://worthacent.com/brand/seo/organization-logo-512x512.png", width: 512, height: 512 },
    });
    expect(site).toMatchObject({ "@type": "WebSite", "@id": "https://worthacent.com/#website", publisher: { "@id": "https://worthacent.com/#organization" } });
    expect(Object.keys(org!).sort()).toEqual(["@context", "@id", "@type", "logo", "name", "url"]);
  });
});

describe("old branding is gone", () => {
  it("no temporary SVG icon, ¢ mark component or text wordmark remains in the source", () => {
    expect(existsSync(path.join(ROOT, "src/app/icon.svg"))).toBe(false);
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : [path.join(d, n)]));
    for (const f of walk(path.join(ROOT, "src")).filter((f) => /\.(tsx?|css)$/.test(f))) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/LogoMark|\/icon\.svg|>ACent</);
    }
  });
});
