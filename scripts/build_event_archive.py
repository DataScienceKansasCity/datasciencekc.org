#!/usr/bin/env python3
"""Build the DSKC event archive iCal feed at site-build time.

Meetup exposes no past-events feed: the group iCal feed
(https://www.meetup.com/<group>/events/ical/) carries only upcoming/confirmed
events. This script merges two public, auth-free sources into one calendar:

  1. The group iCal feed  — upcoming/confirmed events (title, time, URL, description).
  2. The group events page — server-rendered JSON payload that includes the
     ~10 most recent events (upcoming AND past), the only public source of
     past-event data without Meetup Pro.

The result is written to static/ical/dskc-events.ics (served at
/ical/dskc-events.ics by the Hugo build). Design notes:

  * Rolling window, no state: past events drop out of the archive once they
    fall outside Meetup's ~10-event window. Nothing is stored between runs.
  * Soft-fail per source: a failing/unparseable source is reported on stderr
    and skipped; the script still writes a valid calendar from whatever
    succeeded, and exits non-zero only if BOTH sources fail.
  * Page-only events (past) carry no end time in the payload; DSKC events
    run two hours, so DTEND defaults to start + 2h for those.
  * Members who subscribe to this feed should NOT also subscribe to the raw
    Meetup feed — the UIDs differ and calendars would show duplicates.

If Meetup changes the events-page payload format, parse_events_page() is the
function to update; it locates "Event:<id>":{...} objects and decodes them
with json.JSONDecoder.raw_decode.
"""

import argparse
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

GROUP_SLUG_DEFAULT = "data-science-kc"
CHICAGO = ZoneInfo("America/Chicago")
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)

# Copied verbatim from Meetup's own group feed so subscribed calendars
# resolve America/Chicago correctly.
VTIMEZONE_BLOCK = """BEGIN:VTIMEZONE
TZID:America/Chicago
TZURL:http://tzurl.org/zoneinfo-outlook/America/Chicago
X-LIC-LOCATION:America/Chicago
BEGIN:DAYLIGHT
TZOFFSETFROM:-0600
TZOFFSETTO:-0500
TZNAME:CDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0500
TZOFFSETTO:-0600
TZNAME:CST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE"""


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", "replace")


def ical_unfold(text: str) -> str:
    """RFC 5545 line unfolding: CRLF followed by space/tab continues the line."""
    return re.sub(r"\r?\n[ \t]", "", text)


def ical_text(value: str) -> str:
    """Escape a value for iCal TEXT per RFC 5545 (backslash first)."""
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def fold_line(line: str) -> str:
    """Fold a line to <=75 octets per RFC 5545 without splitting UTF-8 chars."""
    out = []
    current = b""
    limit = 75
    for ch in line:
        b = ch.encode("utf-8")
        if len(current) + len(b) > limit:
            out.append(current.decode("utf-8"))
            current = b" " + b  # continuation lines start with a space
            limit = 75
        else:
            current += b
    if current:
        out.append(current.decode("utf-8"))
    return "\r\n".join(out)


def parse_ical_feed(text: str) -> list[dict]:
    """Extract events from a Meetup group iCal feed."""
    events = []
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", ical_unfold(text), re.S):
        def field(name: str) -> str:
            m = re.search(rf"^{name}(?:;[^:]*)?:(.*)$", block, re.M)
            return m.group(1).strip() if m else ""

        uid = field("UID")
        id_m = re.search(r"event_(\d+)@", uid)
        start_raw = field("DTSTART")
        if not id_m or not start_raw:
            continue
        start_m = re.match(r"(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})", start_raw)
        if not start_m:
            continue
        y, mo, d, h, mi = (int(g) for g in start_m.groups())
        start = datetime(y, mo, d, h, mi, tzinfo=CHICAGO)
        end = None
        end_m = re.match(r"(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})", field("DTEND"))
        if end_m:
            y2, mo2, d2, h2, mi2 = (int(g) for g in end_m.groups())
            end = datetime(y2, mo2, d2, h2, mi2, tzinfo=CHICAGO)
        description = field("DESCRIPTION").replace("\\n", "\n").replace("\\,", ",")
        description = description.replace("\\;", ";").replace("\\\\", "\\")
        events.append({
            "id": id_m.group(1),
            "title": field("SUMMARY").replace("\\,", ","),
            "url": field("URL"),
            "description": description,
            "start": start,
            "end": end,
            "source": "ical",
        })
    return events


def parse_events_page(html: str) -> list[dict]:
    """Extract the embedded Event objects from the group events page.

    The page embeds a JSON-ish payload with entries like
    "Event:317792870":{"__typename":"Event","id":...,"title":...,
    "eventUrl":...,"description":...,"dateTime":"2027-01-14T18:00:00-06:00",
    "status":"ACTIVE",...}. We locate each key and decode the object with
    raw_decode, which handles the JSON escaping correctly.
    """
    events = []
    decoder = json.JSONDecoder()
    seen = set()
    for m in re.finditer(r'"Event:(\d+)":', html):
        event_id = m.group(1)
        if event_id in seen:
            continue
        brace = html.find("{", m.end())
        if brace == -1:
            continue
        try:
            obj, _ = decoder.raw_decode(html, brace)
        except ValueError:
            continue
        seen.add(event_id)
        if not isinstance(obj, dict) or obj.get("__typename") != "Event":
            continue
        if obj.get("status") == "CANCELLED":
            continue
        dt_raw = obj.get("dateTime") or ""
        try:
            dt = datetime.fromisoformat(dt_raw)
        except ValueError:
            continue
        start = dt.astimezone(CHICAGO)
        title = (obj.get("title") or "").strip()
        url = obj.get("eventUrl") or ""
        if not title or not url:
            continue
        description = (obj.get("description") or "").strip()
        events.append({
            "id": event_id,
            "title": title,
            "url": url,
            "description": description,
            "start": start,
            # Past events from the page payload carry no end time; DSKC
            # events run two hours.
            "end": start + timedelta(hours=2),
            "source": "page",
        })
    return events


def merge_events(*sources: list[dict]) -> list[dict]:
    """Merge by event id; earlier sources win, then sort chronologically."""
    merged: dict[str, dict] = {}
    for events in sources:
        for ev in events:
            if ev["id"] not in merged:
                merged[ev["id"]] = ev
    return sorted(merged.values(), key=lambda e: e["start"])


def wall(dt: datetime) -> str:
    """Chicago wall-clock time as an iCal DTSTART-style value."""
    return dt.astimezone(CHICAGO).strftime("%Y%m%dT%H%M%S")


def render_calendar(events: list[dict], dtstamp: str) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Data Science KC//Event Archive 1.0//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "NAME:Data Science KC",
        "X-WR-CALNAME:Data Science KC",
    ]
    lines.extend(VTIMEZONE_BLOCK.split("\n"))
    for ev in events:
        summary = ical_text(ev["title"])
        lines += [
            "BEGIN:VEVENT",
            f"UID:event_{ev['id']}@meetup.com",
            f"DTSTAMP:{dtstamp}",
            f"DTSTART;TZID=America/Chicago:{wall(ev['start'])}",
        ]
        if ev.get("end"):
            lines.append(f"DTEND;TZID=America/Chicago:{wall(ev['end'])}")
        lines.append(f"SUMMARY:{summary}")
        if ev.get("description"):
            lines.append(f"DESCRIPTION:{ical_text(ev['description'])}")
        if ev.get("url"):
            lines.append(f"URL;VALUE=URI:{ev['url']}")
        lines += [
            "STATUS:CONFIRMED",
            "CLASS:PUBLIC",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    return "\r\n".join(fold_line(line) for line in lines) + "\r\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--group", default=GROUP_SLUG_DEFAULT,
        help="Meetup group slug (default: %(default)s)",
    )
    parser.add_argument(
        "--output", default="static/ical/dskc-events.ics",
        help="output .ics path (default: %(default)s)",
    )
    args = parser.parse_args()

    base = f"https://www.meetup.com/{args.group}"
    ical_events: list[dict] = []
    page_events: list[dict] = []
    failures = []

    try:
        ical_events = parse_ical_feed(fetch(f"{base}/events/ical/"))
        print(f"ical feed: {len(ical_events)} upcoming events")
    except Exception as exc:  # noqa: BLE001 — soft-fail by design
        failures.append(f"iCal feed fetch/parse failed: {exc}")
        print(f"WARNING: iCal feed fetch/parse failed: {exc}", file=sys.stderr)

    try:
        page_events = parse_events_page(fetch(f"{base}/events/"))
        print(f"events page: {len(page_events)} events (recent window incl. past)")
    except Exception as exc:  # noqa: BLE001 — soft-fail by design
        failures.append(f"events page fetch/parse failed: {exc}")
        print(f"WARNING: events page fetch/parse failed: {exc}", file=sys.stderr)

    if not ical_events and not page_events:
        for f in failures:
            print(f"ERROR: {f}", file=sys.stderr)
        print("ERROR: both sources failed; not writing output", file=sys.stderr)
        return 1

    events = merge_events(ical_events, page_events)
    dtstamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    calendar = render_calendar(events, dtstamp)

    import os
    os.makedirs(os.path.dirname(args.output) or ".", exist_ok=True)
    tmp = args.output + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as fh:
        fh.write(calendar)
    os.replace(tmp, args.output)
    past = sum(1 for e in events if e["start"] < datetime.now(CHICAGO))
    print(f"wrote {args.output}: {len(events)} events ({past} past, {len(events) - past} upcoming)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
