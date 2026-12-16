import { expect, test } from "@playwright/test";

// Coverage for the home hero (generative network art concept). The hero is
// always rendered, unlike the feed-dependent Next Event / Announcements box.
test("home hero renders headline, CTAs, and stats", async ({ page }) => {
  await page.goto("/");

  const hero = page.getByTestId("home-hero");
  await expect(hero).toBeVisible();
  await expect(
    hero.getByRole("heading", {
      name: "A monthly meetup for data professionals in Kansas City"
    })
  ).toBeVisible();
  await expect(
    hero.getByRole("link", { name: "See upcoming events" })
  ).toHaveAttribute("href", "/meetup");
  await expect(hero.getByRole("link", { name: "Join our Slack" })).toHaveAttribute(
    "href",
    "/slack"
  );

  // Stats band facts must stay accurate.
  const stats = hero.locator(".home-hero-stats");
  await expect(stats).toContainText("2013");
  await expect(stats).toContainText("~2,830");
  await expect(stats).toContainText("Monthly, 2nd Thu, 6pm");
  await expect(stats).toContainText("Keystone CoLAB, Crossroads");
});

test("home hero artwork is decorative and hidden from assistive tech", async ({
  page
}) => {
  await page.goto("/");

  const art = page.locator('[data-testid="home-hero"] .home-hero-art');
  await expect(art).toHaveAttribute("aria-hidden", "true");
  // The SVG itself must not be exposed to the accessibility tree, and it
  // carries no title/text that could leak meaning.
  const svg = art.locator("svg.hero-net");
  await expect(svg).toHaveAttribute("aria-hidden", "true");
  await expect(svg).toHaveAttribute("role", "presentation");
  await expect(svg).not.toContainText(/./);
});

test("home hero has no horizontal overflow at mobile and desktop", async ({
  page
}) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasHorizontalOverflow).toBeFalsy();
    await expect(page.getByTestId("home-hero")).toBeVisible();
  }
});
