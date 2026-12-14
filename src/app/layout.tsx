import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { SITE } from "@/config/site";
import { SkipLink } from "@/components/ui/skip-link";
import "./globals.css";

/** Inter, self-hosted at build time by next/font (D-029). */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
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
