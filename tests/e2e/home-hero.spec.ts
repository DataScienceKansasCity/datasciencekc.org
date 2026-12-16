import { expect, test } from "@playwright/test";

// The "Skyline as Data" home hero renders unconditionally (unlike the
// Next Event / Announcements boxes, which depend on the live Meetup feed),
// so its assertions are deterministic.

test("home hero renders headline, CTAs, and decorative skyline", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: /meetup for data professionals/i })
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
  await expect(stats.nth(2)).toContainText(/2nd Thursday/i);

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
