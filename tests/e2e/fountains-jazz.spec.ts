import { expect, test } from "@playwright/test";

test.describe("fountains & jazz concept", () => {
  test("home banner artwork is decorative and visible", async ({ page }) => {
    await page.goto("/");
    const band = page.locator(".fj-band");
    await expect(band).toBeVisible();
    await expect(band).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator(".fj-band svg")).toHaveCount(1);
  });

  test("event boxes render as ticket stubs when present", async ({ page }) => {
    await page.goto("/");
    const tickets = page.locator(".fj-ticket");
    const ticketCount = await tickets.count();
    test.skip(ticketCount === 0, "no upcoming events or announcements in feed");

    await expect(tickets.first()).toBeVisible();
    // Each ticket carries exactly one hidden decorative motif.
    await expect(
      page.locator(".fj-ticket .fj-motif[aria-hidden='true']"),
    ).toHaveCount(ticketCount);
    // The home smoke contract still holds: an event heading is visible.
    const nextEvent = await page
      .getByRole("heading", { level: 2, name: "Next Event" })
      .count();
    const announcements = await page
      .getByRole("heading", { level: 2, name: "Announcements" })
      .count();
    expect(nextEvent + announcements).toBeGreaterThan(0);
  });

  test("dark mode keeps the concept coherent", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("appearance", "dark"));
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".fj-band svg")).toBeVisible();
  });

  test("ticket wobble is disabled for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const ticket = page.locator(".fj-ticket").first();
    test.skip((await ticket.count()) === 0, "no event tickets in feed");
    await ticket.hover();
    await expect(ticket).toHaveCSS("transform", "none");
  });
});
