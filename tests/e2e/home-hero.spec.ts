import { expect, test } from "@playwright/test";

// The "Skyline as Data" home hero renders unconditionally (unlike the
// Next Event / Announcements boxes, which depend on the live Meetup feed),
// so its assertions are deterministic.

test("home hero renders headline, CTAs, and decorative skyline", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: /meetup for the data community/i })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "See upcoming events" })).toHaveAttribute(
    "href",
    "/meetup"
  );
  await expect(page.getByRole("link", { name: "Join our Slack" })).toHaveAttribute(
    "href",
    "/slack"
  );

  // The skyline art is decorative and must stay hidden from assistive tech.
  const skyline = page.locator(".dskc-hero-skyline");
  await expect(skyline).toHaveAttribute("aria-hidden", "true");
  await expect(skyline.locator("svg")).toBeAttached();
});

test("home quick facts and partners strip render below the hero", async ({ page }) => {
  await page.goto("/");

  const stats = page.locator(".dskc-stat");
  await expect(stats).toHaveCount(3);
  await expect(stats.nth(0)).toContainText("2013");
  await expect(stats.nth(1)).toContainText(/2,800\+/);
  // Card 3 names the official channels. Dates, times, and venues are set per
  // event, so the band must not assert a standing schedule.
  await expect(stats.nth(2)).toContainText(/Official channels/i);
  await expect(stats.nth(2)).toContainText(/LinkedIn/i);
  await expect(page.locator(".dskc-quickfacts")).not.toContainText(/2nd Thursday/i);

  // Scope to the partners strip: KC Digital Drive also appears in the
  // sponsors list further down the page.
  const partners = page
    .locator(".dskc-partners")
    .getByRole("link", { name: "KC Digital Drive" });
  await expect(partners).toBeVisible();
  await expect(partners).toHaveAttribute("href", "https://www.kcdigitaldrive.org/");
});

for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 }
]) {
  test(`home hero causes no horizontal overflow at ${viewport.name} width`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasHorizontalOverflow).toBeFalsy();
  });
}

test("home hero expands to full width on wide screens", async ({ page }) => {
  // At >=1280px the hero breaks out of the inset content column and spans the
  // viewport (full-bleed) instead of floating with wide gutters.
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const box = await page.locator(".dskc-hero").boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(1200); // the inset column is 1024px wide
    expect(box!.x).toBeLessThan(50); // reaches the left viewport edge
  }
});

test("hero animations are disabled under prefers-reduced-motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const hero = page.locator(".dskc-hero");
  expect(await hero.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  for (const plot of await hero.locator(".dskc-plot").all()) {
    await expect(plot.locator("path").first()).toHaveCSS("opacity", "1");
  }
});

test("tower windows change patterns while the network carries a signal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const skyline = page.locator(".dskc-hero-skyline");
  await expect(skyline.locator(".dskc-plot")).toHaveCount(2);
  // Sample the same animations at two instants without waiting for a real cycle.
  const sample = (time: number) => skyline.evaluate((el, ms) => {
    for (const animation of el.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = ms;
    }
    return {
      plots: Array.from(el.querySelectorAll(".dskc-plot"), (plot) =>
        Array.from(plot.children, (layer) => getComputedStyle(layer).opacity)
      ),
      windows: Array.from(el.querySelectorAll(".dskc-window"), (light) =>
        getComputedStyle(light).opacity
      ),
      signal: getComputedStyle(el.querySelector(".dskc-signal")!).strokeDashoffset
    };
  }, time);
  const start = await sample(0);
  const later = await sample(4500);
  expect(later.windows).not.toEqual(start.windows);
  expect(later.signal).not.toEqual(start.signal);
  for (const [index, plot] of later.plots.entries()) {
    expect(plot).not.toEqual(start.plots[index]);
  }
});

test("hero has no axe violations", async ({ page }) => {
  const AxeBuilder = (await import("@axe-core/playwright")).default;
  await page.goto("/");

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .exclude('iframe[src*="youtube.com"]')
    .exclude('iframe[src*="youtube-nocookie.com"]')
    .analyze();

  const blocking = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );
  expect(
    blocking,
    blocking.map((v) => v.id).join(", ")
  ).toEqual([]);
});

test("Union Station's ribbed roof spans both wings without reflection", async ({ page }) => {
  await page.goto("/");
  const roof = page.locator("#dskcWingRoof");
  const arches = (await page.locator("#dskcStationArches").boundingBox())!;
  const ribs = roof.locator('path[fill="url(#dskcRoof)"]');
  const span = (await ribs.boundingBox())!;
  expect(span.x).toBeLessThan(arches.x);
  expect(span.x + span.width).toBeGreaterThan(arches.x + arches.width);
  expect(await ribs.evaluate((el) => (el as SVGPathElement).getScreenCTM()!.a)).toBeGreaterThan(0);
});

test("skyline keeps the four Sky Stations and downtown landmarks in frame", async ({ page }) => {
  await page.goto("/");
  const skyline = page.locator(".dskc-hero-skyline");
  await expect(skyline.locator("#dskcSkyStations use")).toHaveCount(4);
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    // Measure the SVG geometry and viewport in the same layout pass.
    const { frame, landmarks } = await skyline.evaluate((el) => ({
      frame: el.getBoundingClientRect().toJSON(),
      landmarks: [
        "#dskcPeak", "#dskcSkyStations", "#dskcKauffman",
        "#dskcStationArches", "#dskcArena", "#dskcCityHall"
      ].map((selector) => el.querySelector(selector)!.getBoundingClientRect().toJSON())
    }));
    for (const box of landmarks) {
      expect(box.height).toBeGreaterThan(0);
      expect(box.x).toBeGreaterThan(frame.x);
      expect(box.y).toBeGreaterThan(frame.y);
      expect(box.x + box.width).toBeLessThan(frame.x + frame.width);
      expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
    }
  }
});
