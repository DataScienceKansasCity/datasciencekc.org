import { expect, test } from "@playwright/test";

test("home page smoke test", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Data Science Kansas City/i);
  // Social share metadata must reference the social card, and the card must
  // actually be served at its published URL. The tags come from the site-wide
  // `images` param, which Hugo's internal SEO templates also use to pick the
  // summary_large_image Twitter card; exactly one og:image guards against
  // duplicate tags if a second mechanism is ever added.
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/img\/dskc-social\.png$/
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    /\/img\/dskc-social\.png$/
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image"
  );
  const socialCard = await page.request.get("/img/dskc-social.png");
  expect(socialCard.status()).toBe(200);
  await expect(
    page.getByText("Connecting, Learning, and Growing Together in the Heart of America")
  ).toBeVisible();
  // The top section (Next Event / Announcements) is intentionally not asserted:
  // it renders only when the live Meetup feed has events or an announcement is
  // unexpired, and either input can be absent with no code change (the feed
  // fetch fails soft to empty; announcements expire by date). The hide-after
  // mechanism keeps deterministic coverage in the 2038-clock test below.
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Announcements" })).toBeVisible();
  await expect(page.locator('iframe[src*="youtube.com"]')).toBeAttached();
  // Home photos live in assets/ and go through Blowfish figure processing:
  // lazy loading, responsive srcset, and intrinsic width/height (CLS).
  const firstPhoto = page.locator("figure img").first();
  await expect(firstPhoto).toHaveAttribute("loading", "lazy");
  await expect(firstPhoto).toHaveAttribute("srcset", /800w/);
  await expect(firstPhoto).toHaveAttribute("width", /^\d+$/);
  await expect(firstPhoto).toHaveAttribute("height", /^\d+$/);

  const currentSponsors = page
    .getByText("2026-2027 Sponsors:")
    .locator("xpath=following-sibling::ul[1]");
  await expect(currentSponsors.locator("li")).toHaveText([
    "C2FO — Partner",
    "Burns & McDonnell — Partner"
  ]);
  await expect(page.getByText("Past sponsors include:")).toBeVisible();

  // The calendar subscribe link lives in the always-visible "Get Involved"
  // section (the Next Event box above it is feed-dependent, so this is the
  // deterministic place to assert it).
  const calendarSubscribe = page.getByRole("link", { name: /Subscribe to our event calendar/i });
  await expect(calendarSubscribe).toBeVisible();
  await expect(calendarSubscribe).toHaveAttribute(
    "href",
    "https://www.meetup.com/data-science-kc/events/ical/"
  );
});

test("expired announcement is hidden from the home page", async ({ page }) => {
  // The clock server runs on a fixed port in CI (playwright.config.ts);
  // DSKC_CLOCK_BASE_URL lets alternate configs (e.g. pwlocal) point at
  // their own port without changing this test's behavior.
  await page.goto(process.env.DSKC_CLOCK_BASE_URL ?? "http://127.0.0.1:1314/");

  await expect(
    page.getByText("Connecting, Learning, and Growing Together in the Heart of America")
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Announcements" })).toHaveCount(0);
});

test("mobile nav opens, shows links, and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const menuButton = page.getByTestId("mobile-menu-button");
  const menuWrapper = page.getByTestId("mobile-menu-wrapper");

  await expect(menuWrapper).toHaveCSS("visibility", "hidden");
  await menuButton.click();

  await expect(menuWrapper).toHaveCSS("visibility", "visible");
  await expect(menuWrapper.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(menuWrapper.getByRole("link", { name: "Announcements" })).toBeVisible();

  await page.getByTestId("mobile-menu-close-button").click();
  await expect(menuWrapper).toHaveCSS("visibility", "hidden");
});

test("announcements index page loads", async ({ page }) => {
  await page.goto("/posts/");
  await expect(page).toHaveTitle(/Announcements/i);
  await expect(page.locator("main header h1")).toHaveText(/Announcements/i);
  await expect(
    page.getByRole("link", { name: /Call for Speakers: Startup Showcase \(May 14, 2026\)/i })
  ).toBeVisible();
});

test("home nav link from posts returns to home page", async ({ page }) => {
  await page.goto("/posts/");
  await page.getByRole("link", { name: "Home" }).first().click();
  await expect(page).toHaveURL("/");
});

test("2026-2027 event schedule post loads", async ({ page }) => {
  await page.goto("/posts/2026-08-21-save-the-dates-2026-2027/");
  await expect(page).toHaveTitle(/Save the Dates: Data Science KC's 2026-2027 Season/i);
  await expect(page.getByRole("heading", { name: "2026-2027 Tentative Schedule" })).toBeVisible();
  await expect(page.getByRole("link", { name: /RSVP for the September event/i })).toBeVisible();
});

test("call for speakers post loads", async ({ page }) => {
  await page.goto("/posts/2026-02-22-startup-showcase/");
  await expect(page).toHaveTitle(/Call for Speakers: Startup Showcase \(May 14, 2026\)/i);
  await expect(page.locator("main article header h1")).toContainText("Startup Showcase");
});

test("university showcase post loads", async ({ page }) => {
  await page.goto("/university-showcase/");
  await expect(page).toHaveTitle(/Call for Speakers: University Showcase \(Nov\. 12, 2026\)/i);
  await expect(page.getByRole("heading", { name: /About the University Showcase/i })).toBeVisible();
  await expect(page.getByText(/third annual Student Showcase event/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /Register for the event on Meetup/i })).toHaveAttribute(
    "href",
    "https://www.meetup.com/data-science-kc/events/316505128/"
  );
  await expect(page.getByRole("link", { name: /Submit your talk: Sign up to present/i })).toHaveAttribute(
    "href",
    "https://docs.google.com/forms/d/1WlmbJ2sjKnnNVCKGhDXJniJgPaHLys1sszCwUI-Mzp0/viewform"
  );
  await expect(page.getByText(/Thursday, November 12, 2026 @ 6:00 PM/)).toBeVisible();
  await expect(page.getByText(/different building at Burns & McDonnell than last year/i)).toBeVisible();
  await expect(page.getByText(/submit a presentation idea/i)).toBeVisible();
});
