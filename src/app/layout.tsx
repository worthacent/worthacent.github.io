import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { BRAND_ICONS, defaultOpenGraph, defaultTwitter } from "@/config/brand";
import { SITE } from "@/config/site";
import { SkipLink } from "@/components/ui/skip-link";
import "./globals.css";

/** Inter, self-hosted at build time by next/font (D-029). */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  // Resolves the relative sharing-image URLs below to absolute production URLs.
  metadataBase: new URL(SITE.url ?? "https://worthacent.com"),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  // Official favicons and touch icons (D-056). Declared here, once, for every page.
  icons: {
    icon: [
      { url: BRAND_ICONS.ico, sizes: "any" },
      ...BRAND_ICONS.png.map((i) => ({ url: i.url, type: "image/png", sizes: `${i.size}x${i.size}` })),
    ],
    apple: BRAND_ICONS.apple.map((i) => ({ url: i.url, type: "image/png", sizes: `${i.size}x${i.size}` })),
  },
  // Brand-level sharing defaults. A page that sets its own `openGraph` replaces
  // this object, so it starts from `defaultOpenGraph` (see the homepage).
  openGraph: defaultOpenGraph,
  twitter: defaultTwitter,
  // No page is indexed until the site has real content (SITE.indexable).
  robots: SITE.indexable ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-US" className={`${inter.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col bg-bg font-sans text-body">
        <SkipLink />
        {children}
      </body>
    </html>
  );
}
