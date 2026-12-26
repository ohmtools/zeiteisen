import { bytesOf } from "~/lib/model/names";
import type { CalendarEntry } from "./entries";

// RFC 5545

const MOST_BYTES = 75;

/** A longer line goes on after a line break and a blank. */
function folded(line: string) {
  if (bytesOf(line) <= MOST_BYTES) return line;
  let text = "";
  let bytes = 0;
  for (const sign of line) {
    const more = bytesOf(sign);
    if (bytes + more > MOST_BYTES) {
      text += "\r\n ";
      bytes = 1;
    }
    text += sign;
    bytes += more;
  }
  return text;
}

const CONTROLS = /[^\P{Cc}\n\t]/gu;

const escaped = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(CONTROLS, "")
    .replace(/[\\;,]/g, String.raw`\$&`)
    .replaceAll("\n", String.raw`\n`);

const lines = (...all: string[]) =>
  all.map((line) => `${folded(line)}\r\n`).join("");

/** `20261007T063000Z` */
const written = (instant: Temporal.Instant) =>
  instant.toString({ smallestUnit: "second" }).replace(/[-:]/g, "");

export const writtenEntry = (
  { uid, title, start, end, description, room }: CalendarEntry,
  now: Temporal.Instant,
) =>
  lines(
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `SUMMARY:${escaped(title)}`,
    `DTSTAMP:${written(now)}`,
    `DTSTART:${written(start)}`,
    `DTEND:${written(end)}`,
    ...(description ? [`DESCRIPTION:${escaped(description)}`] : []),
    ...(room ? [`LOCATION:${escaped(room)}`] : []),
    "END:VEVENT",
  );

export const writtenCalendar = (name: string, entries: string[]) =>
  [
    lines(
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "CALSCALE:GREGORIAN",
      "PRODID:zeiteisen/ics",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escaped(name)}`,
      "X-PUBLISHED-TTL:PT1H",
    ),
    ...entries,
    lines("END:VCALENDAR"),
  ].join("");
