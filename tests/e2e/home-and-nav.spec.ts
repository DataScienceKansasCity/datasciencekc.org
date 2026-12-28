import { expect, test } from "@playwright/test";

test("home page smoke test", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Data Science Kansas City/i);
  for (const size of ["256x256", "any"]) {
    const icon = page.locator(`link[rel="icon"][sizes="${size}"]`);
    await icon.evaluate(async (link: HTMLLinkElement) => {
      const image = new Image();
      image.src = link.href;
      await image.decode();
    });
  }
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
    page.getByText("Connecting, Learning, and Growing in the Heart of America")
  ).toBeVisible();
  // The live Next Event / Announcements section is optional here:
  // it renders only when the live Meetup feed has events or an announcement is
  // unexpired, and either input can be absent with no code change (the feed
  // fetch fails soft to empty; announcements expire by date). The hide-after
  // mechanism keeps deterministic coverage in the 2038-clock test below.
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Announcements" })).toBeVisible();
  await expect(page.getByRole("link", { name: "About", exact: true })).toBeVisible();
  // Home photos live in assets/ and go through Blowfish figure processing:
  // lazy loading, responsive srcset, and intrinsic width/height (CLS).
  const firstPhoto = page.locator("figure img").first();
  await expect(firstPhoto).toHaveAttribute("loading", "lazy");
  await expect(firstPhoto).toHaveAttribute("srcset", /800w/);
  await expect(firstPhoto).toHaveAttribute("width", /^\d+$/);
  await expect(firstPhoto).toHaveAttribute("height", /^\d+$/);

  const logos = page.locator(".kc-support-grid a img, .kc-community-grid a img");
  await expect(logos).toHaveCount(9);
  for (const logo of await logos.all()) {
    await logo.scrollIntoViewIfNeeded();
    await expect(logo).toHaveCSS("cursor", "pointer");
    await logo.evaluate((img: HTMLImageElement) => img.decode());
  }
  const currentSponsors = page
    .getByRole("heading", { name: /2026–2027 sponsors/i })
    .locator("xpath=following-sibling::ul[1]");
  await expect(currentSponsors.locator("li")).toHaveText([
    "C2FO Partner",
    "Burns & McDonnell Partner",
    "Snowflake",
    "Caymus Partners"
  ]);
  const sponsorLogos = await currentSponsors.locator("img").all();
  await expect(currentSponsors.locator("strong")).toHaveText(["Partner", "Partner"]);
  const primary = (await sponsorLogos[0].boundingBox())!;
  for (const logo of sponsorLogos.slice(2)) {
    const box = (await logo.boundingBox())!;
    expect(box.y).toBeGreaterThan(primary.y + primary.height);
    expect(box.width).toBeLessThan(primary.width);
  }
  await expect(page.getByRole("heading", { name: "Past sponsors" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Americo" })).toBeVisible();

  const communities = page.locator("#communities");
  await expect(communities.getByRole("link", { name: "TechKC" })).toHaveAttribute("href", "https://techkc.org/");
  await expect(communities.getByRole("heading", { name: "Local data communities" })).toBeVisible();
  await expect(communities.getByRole("link", { name: "KC Data Professionals" })).toHaveAttribute(
    "href", "https://kcdataprofessionals.org/"
  );
  await expect(communities.getByRole("link", { name: "Kansas City Postgres User Group" })).toHaveAttribute(
    "href", "https://www.meetup.com/kansas-city-postgres-user-group/"
  );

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
  await page.goto("http://127.0.0.1:1314/");

  await expect(
    page.getByText("Connecting, Learning, and Growing in the Heart of America")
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
  await expect(menuWrapper.getByRole("link", { name: "About" })).toBeVisible();
  await expect(menuWrapper.getByRole("link", { name: "Announcements" })).toBeVisible();

  await page.getByTestId("mobile-menu-close-button").click();
  await expect(menuWrapper).toHaveCSS("visibility", "hidden");
});

test("announcements index page loads", async ({ page }) => {
  await page.goto("/posts/");
  await expect(page).toHaveTitle(/Announcements/i);
  await expect(page.locator("main header h1")).toHaveText(/Announcements/i);
  const season = page.locator("article").filter({ hasText: "Save the Dates" }).first();
  await expect(season.locator(".article-link__summary")).toContainText("Kansas City’s");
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

test("community links lead to the contact section and About page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Featured programs" })).toBeVisible();
  for (const name of ["University Showcase", "Startup Showcase", "DSKC Social", "Community Days"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Community Days" })).toHaveAttribute(
    "href", "https://communitydays.info/"
  );
  for (const name of ["Propose a talk", "Volunteer", "Sponsor an event"]) {
    await expect(page.getByRole("link", { name })).toHaveAttribute("href", /^mailto:dskc\.group@gmail\.com/);
  }
  await expect(page.locator("#sponsors")).not.toContainText("Interested in partnering");
  await expect(page.locator("#contact")).toBeVisible();
  await expect(page.locator("#contact a").first()).toHaveAttribute("href", "mailto:dskc.group@gmail.com");
  await page.getByRole("link", { name: /About our community/ }).click();
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(page.locator("main")).toContainText("Keystone Colab hosts many of our meetups.");
  await expect(page.getByRole("heading", { name: "Topics we explore" })).toBeVisible();
  await expect(page.locator('iframe[src*="youtube.com"]')).toBeAttached();
});
