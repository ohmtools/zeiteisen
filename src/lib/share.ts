import { parseQuery, withQuery } from "ufo";
import * as z from "zod/mini";
import { appRoot } from "@/lib/catalog";
import { getProfileFile, getSharedTimetables, type Profile } from "@/lib/primitives/profile";
import { sharedTimetableSchema, type SharedTimetable } from "@/lib/primitives/timetable";

// The share link carries a profile as `SharedTimetable[]` (per timetable its
// content hash and the `enabled` bits), no names — not even the profile's,
// the receiver is asked for one. It is query syntax in the fragment, which
// never reaches the server (no logs; `/s/` is a static copy of the page):
//
//   https://host/s/#v=1&t=1D3m7bpm._________g&t=Cfwjq5pk.__-A
//
// `v` is the version, one `t` per timetable = `<hash>.<bits>` (both
// base64url, so `.` never appears inside either and nothing gets
// percent-encoded), or `<hash>` alone when every subject is enabled. Short enough to stay readable, so no compression. The
// global `SemesterDates` never travel in a link or a file.
type ShareEnvelope = { v: 1; timetables: SharedTimetable[] };

const envelopeSchema: z.ZodMiniType<ShareEnvelope> = z.object({
  v: z.literal(1),
  // A link without timetables would import an empty profile: not a link.
  timetables: z.array(sharedTimetableSchema).check(z.minLength(1)),
});

// Longer links get cut by chat apps and mail clients, so past this the copy
// button turns off and the JSON download takes over.
export const MAX_SHARE_LENGTH = 1500;

const SEPARATOR = ".";

// The query string alone, without `#`.
export function encodeShare(profile: Profile): string {
  const t = getSharedTimetables(profile).map(({ hash, subjects }) =>
    subjects === undefined ? hash : hash + SEPARATOR + subjects,
  );
  return withQuery("", { v: 1, t }).slice(1);
}

export function decodeShare(query: string): SharedTimetable[] | null {
  try {
    const { v, t } = parseQuery(query);
    const parts = t === undefined ? [] : Array.isArray(t) ? t : [t];
    const parsed = envelopeSchema.safeParse({
      v: Number(v),
      timetables: parts.map(String).map((part) => {
        const at = part.indexOf(SEPARATOR);
        if (at < 0) return { hash: part };
        return { hash: part.slice(0, at), subjects: part.slice(at + 1) };
      }),
    });
    return parsed.success ? parsed.data.timetables : null;
  } catch {
    return null;
  }
}

// Accepts a whole link, `#v=1&t=…` or the query alone, so the import dialog
// takes whatever the user copied: a link inside a message too (words before
// it, a hashtag among them, a sentence's full stop or words after it). Both
// halves of a `t` are base64url, so the punctuation cut off is never part of
// the link.
export function decodeShareInput(input: string): SharedTimetable[] | null {
  const text = input.trim();
  if (!text) return null;
  // `encodeShare` writes the version first.
  const link = text.indexOf("#v=");
  const at = link < 0 ? text.indexOf("#") : link;
  const [query] = (at < 0 ? text : text.slice(at + 1)).split(/\s/);
  return decodeShare(query.replace(/[.,;:!?)\]>'"]+$/, ""));
}

// The link that was opened directly. Read once on the first render, before
// `useShareLink` strips the URL back to the bare page. As a pasted one: a mail
// or chat program may have taken the sentence's full stop into the link.
export function payloadFromLocation(): SharedTimetable[] | null {
  return decodeShareInput(window.location.hash);
}

// On `/s/`, not the app root: `dist/s/index.html` is the same page with the
// "timetable shared" link preview card (see `vite.config.ts`).
export function shareUrl(query: string): string {
  return `${appRoot()}s/#${query}`;
}

// The downloaded profile `.json`: its full timetables, so it imports on a
// device with neither the catalog nor the files. Indented for reading.
export function profileFileText(profile: Profile): string {
  return JSON.stringify(getProfileFile(profile), null, 2);
}
