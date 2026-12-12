/**
 * Market configuration (approved 2026-12-12: United States, USD, US English).
 *
 * Kept as data rather than hard-coded in formatters, so more markets and
 * currencies can be added later: add a currency here, then add a market entry.
 * Stored money values always carry their own currency (see moneySchema).
 */

export const SUPPORTED_CURRENCIES = ["USD"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export type MarketConfig = {
  code: string;
  locale: string;
  currency: CurrencyCode;
  /**
   * IANA time zone used to DISPLAY dates. Timestamps are always STORED in UTC.
   * Approved 2026-12-12: America/New_York. Intl applies EST/EDT daylight-saving
   * rules automatically. Change it here to reconfigure the whole site.
   */
  displayTimeZone: string;
};

export const MARKETS = {
  US: { code: "US", locale: "en-US", currency: "USD", displayTimeZone: "America/New_York" },
} as const satisfies Record<string, MarketConfig>;

export const DEFAULT_MARKET: MarketConfig = MARKETS.US;
