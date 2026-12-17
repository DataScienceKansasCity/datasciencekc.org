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

test("home hero shows the full DSKC tagline above the headline", async ({ page }) => {
  // The kicker is DSKC's real tagline; it renders as a standalone line above
  // the headline. Prose content elsewhere on the page also contains a similar
  // phrase, so scope the assertion to the hero kicker.
  await page.goto("/");

  await expect(page.locator(".dskc-hero-kicker")).toHaveText(
    "Connecting, Learning, and Growing in the Heart of America"
  );
});

test("home hero skyline is decorative and includes the water reflection", async ({ page }) => {
  // Variant D adds a mirrored water reflection under the skyline. Both the
  // skyline and the reflection are decorative artwork inside the
  // aria-hidden band, so they must never surface to assistive tech.
  await page.goto("/");

  const skyline = page.locator(".dskc-hero-skyline");
  await expect(skyline).toHaveAttribute("aria-hidden", "true");
  await expect(skyline.locator("svg .dskc-art-reflection")).toBeAttached();
  // Stars hang in the sky above the rooftops (decorative group inside the
  // same aria-hidden band).
  await expect(skyline.locator("svg .dskc-art-tw circle").first()).toBeAttached();
});

for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1920, height: 1080 }
]) {
  test(`home hero skyline band renders at ${viewport.name} width`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");

    const skyline = page.locator(".dskc-hero-skyline svg");
    await expect(skyline).toBeVisible();
    const box = await skyline.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(80); // band keeps its presence on mobile
    // No horizontal overflow introduced by the slice-cropped skyline.
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasHorizontalOverflow).toBeFalsy();
  });
}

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

  const animationName = await page
    .locator(".dskc-trend-path")
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe("none");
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
