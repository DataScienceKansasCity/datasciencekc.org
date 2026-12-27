import { expect, test } from "@playwright/test";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { promisify } from "node:util";

// Build against a local feed so the card and RSVP links are covered even when
// Meetup has no upcoming events or is unavailable during a CI run.
test("next event directs visitors to the earliest active Meetup for RSVPs", async ({ page }, testInfo) => {
  const event = (id: string, date: string, status = "CONFIRMED") => [
    "BEGIN:VEVENT",
    "UID:" + id,
    "DTSTAMP:20250101T000000Z",
    "DTSTART:" + date,
    "SUMMARY:Local data\\,",
    "  shared discoveries",
    "LOCATION:Main Hall\\, Kansas City",
    "URL;VALUE=URI:https://www.meetup.com/data-science-kc/events/" + id + "/",
    "STATUS:" + status,
    "END:VEVENT"
  ].join("\r\n");
  const feed = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    event("1", "20250101T000000Z"),
    event("2", "20270102T000000Z", "CANCELLED"),
    event("3", "20270304T000000Z"),
    event("4", "20270115T000000Z"),
    "END:VCALENDAR"
  ].join("\r\n");
  const server = createServer((_, response) => {
    response.writeHead(200, { "Content-Type": "text/calendar" });
    response.end(feed);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const dest = testInfo.outputPath("site");
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing calendar server address");
    await promisify(execFile)("hugo", ["--clock", "2026-12-01T12:00:00Z", "--destination", dest, "--noBuildLock"], {
      env: { ...process.env, HUGO_PARAMS_MEETUPICALURL: `http://127.0.0.1:${address.port}/events/ical/` }
    });
  } finally {
    server.close();
  }

  const html = await readFile(testInfo.outputPath("site", "index.html"), "utf8");
  await page.route("**/*", (route) => {
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html", body: html });
    }
    return route.abort();
  });
  await page.goto("/");
  await expect(page.getByText("Local data, shared discoveries")).toBeVisible();
  await expect(page.getByText("Main Hall, Kansas City")).toBeVisible();
  await expect(page.locator("time")).toHaveText("Thursday, January 14, 2027 at 6:00 PM CST");
  await expect(page.getByRole("link", { name: "RSVP on Meetup" })).toHaveAttribute("href", /events\/4\/$/);
  const card = page.getByRole("region", { name: "Next event" });
  await expect(card.locator("a[download]")).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Add to calendar" })).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Local data, shared discoveries" })).toHaveAttribute(
    "href", "https://www.meetup.com/data-science-kc/events/4/"
  );
});
