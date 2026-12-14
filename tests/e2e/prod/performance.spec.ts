import { expect, test, type Page } from "@playwright/test";

/**
 * Performance measurement of the production build with the approved tooling
 * (Playwright + installed Edge + Chrome DevTools Protocol). THIS IS NOT LIGHTHOUSE:
 * no Lighthouse score is produced. Throttling approximates Lighthouse's mobile profile
 * (150 ms RTT, 1.6 Mbps down, 750 kbps up, 4x CPU slowdown).
 */
type Metrics = {
  ttfbMs: number;
  fcpMs: number;
  lcpMs: number;
  cls: number;
  requests: number;
  transferKB: number;
  scriptKB: number;
  fontKB: number;
  cssKB: number;
};

async function measure(page: Page, url: string, throttled: boolean): Promise<Metrics> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (throttled) {
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp: number; __cls: number };
    w.__lcp = 0;
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    const w = window as unknown as { __lcp: number; __cls: number };
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const kb = (f: (r: PerformanceResourceTiming) => boolean) =>
      Math.round(res.filter(f).reduce((s, r) => s + r.transferSize, 0) / 102.4) / 10;
    return {
      ttfbMs: Math.round(nav.responseStart - nav.startTime),
      fcpMs: Math.round(fcp),
      lcpMs: Math.round(w.__lcp),
      cls: Math.round(w.__cls * 1000) / 1000,
      requests: res.length + 1,
      transferKB: Math.round((res.reduce((s, r) => s + r.transferSize, 0) + nav.transferSize) / 102.4) / 10,
      scriptKB: kb((r) => r.initiatorType === "script" || r.name.endsWith(".js")),
      fontKB: kb((r) => /\.woff2?($|\?)/.test(r.name)),
      cssKB: kb((r) => r.name.endsWith(".css")),
    };
  });
}

for (const [label, width, height, throttled] of [
  ["mobile 390px, throttled", 390, 844, true],
  ["desktop 1440px, unthrottled", 1440, 900, false],
] as const) {
  test(`performance (not Lighthouse): home, ${label}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const m = await measure(page, "/", throttled);
    await info.attach(`perf-${width}`, { body: JSON.stringify(m, null, 2), contentType: "application/json" });
    // Core Web Vitals "good" thresholds.
    expect(m.cls).toBeLessThanOrEqual(0.1);
    expect(m.lcpMs).toBeLessThanOrEqual(2500);
  });
}
