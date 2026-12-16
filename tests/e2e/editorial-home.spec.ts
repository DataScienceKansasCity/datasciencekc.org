import { expect, test } from "@playwright/test";

// "Editorial Journal" front-page furniture. The asserted copy is static, so
// these checks do not depend on the live Meetup feed or announcement expiry.

test("home masthead carries the Kansas City edition line", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("Kansas City Edition")).toBeVisible();
  await expect(page.getByText(/Est\. 2013/)).toBeVisible();
  // The decorative fountain glyph must stay hidden from assistive technology.
  await expect(page.locator("svg.ed-glyph")).toHaveAttribute("aria-hidden", "true");
});

test("home foregrounds recent writing and the archive", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 2, name: "Latest News" })).toBeVisible();
  // The lead story links to a post and carries a standfirst and a date.
  const lead = page.locator(".ed-lead").first();
  await expect(lead.locator(".ed-lead-title a")).toBeVisible();
  await expect(lead.locator(".ed-standfirst")).toBeVisible();
  await expect(lead.locator(".ed-byline time")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "From the Archive" })
  ).toBeVisible();
});

test("home features the Paper Club program band", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 2, name: "Paper Club" })).toBeVisible();
  const link = page.locator(".ed-program-action a");
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/meetup");
});
