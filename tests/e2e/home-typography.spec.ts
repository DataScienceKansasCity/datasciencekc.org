import { expect, test } from "@playwright/test";

// Bold conference typography concept: poster hero, topic marquee, and the
// community values band. All three are static (no feed dependency),
// so these assertions are deterministic.

test("poster hero shows the group identity and calls to action", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Data Science Kansas City",
      exact: true
    })
  ).toBeVisible();
  const hero = page.locator(".kc-hero");
  // The kicker must carry only safe claims; founding year and member
  // counts were dropped by client direction and must not reappear.
  await expect(hero.getByText("Free to attend")).toBeVisible();
  await expect(hero).not.toContainText("Est. 2013");
  await expect(hero).not.toContainText("members");

  const upcoming = hero.getByRole("link", { name: "See upcoming events" });
  await expect(upcoming).toBeVisible();
  await expect(upcoming).toHaveAttribute("href", "/meetup");
  const slack = hero.getByRole("link", { name: "Join the Slack" });
  await expect(slack).toBeVisible();
  await expect(slack).toHaveAttribute("href", "/slack");
});

test("topic marquee lists topics and stays inside the page", async ({ page }) => {
  await page.goto("/");

  const marquee = page.getByTestId("topic-marquee");
  await expect(marquee).toBeVisible();
  await expect(marquee).toContainText("Python");
  await expect(marquee).toContainText("Machine Learning");

  // The scrolling track must not create horizontal overflow.
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
});

test("marquee animation is disabled under prefers-reduced-motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const track = page.locator(".kc-marquee__track");
  await expect(track).toBeVisible();
  await expect(track).toHaveCSS("animation-name", "none");
});

test("values band states what members get without asserting a fixed schedule", async ({ page }) => {
  await page.goto("/");

  const values = page.getByTestId("community-values");
  await expect(values).toBeVisible();
  await expect(values).toContainText("Talks");
  await expect(values).toContainText("Projects");
  await expect(values).toContainText("Community");
  // Dates and locations are set per event; the band must not assert a
  // fixed cadence, time, or venue as fact.
  await expect(values).not.toContainText("Thursday");
  await expect(values).not.toContainText("6:00");
  await expect(values).not.toContainText("Keystone");
  // The schedule caveat note was removed by client direction; the band
  // is three blocks only and must not carry leftover note text.
  await expect(values).not.toContainText("Dates and locations vary");
});
