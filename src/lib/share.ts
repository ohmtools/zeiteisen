import { parseQuery, withQuery } from "ufo";
import * as z from "zod/mini";
import { appRoot } from "@/lib/catalog";
import type { Catalog } from "@/lib/primitives/catalog";
import {
  getProfileFile,
  getSharedTimetables,
  isKnownSharedProfile,
  profileByName,
  timetablesOutsideCatalog,
  type Profile,
  type ProfileName,
} from "@/lib/primitives/profile";
import {
  sharedTimetableSchema,
  type SharedTimetable,
  type Timetable,
} from "@/lib/primitives/timetable";

type ShareEnvelope = { v: 1; timetables: SharedTimetable[] };

const envelopeSchema: z.ZodMiniType<ShareEnvelope> = z.object({
  v: z.literal(1),
  timetables: z.array(sharedTimetableSchema).check(z.minLength(1)),
});

// Chat apps and mail clients cut longer links.
export const MAX_SHARE_LENGTH = 1500;

const SEPARATOR = ".";

// All a link's fragment holds, ending in base64url, which may be percent-encoded.
const LINK_QUERY = /^(?:[\w.=&-]|%2[DE]|%5F)*(?:[\w-]|%2D|%5F)/i;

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

export function decodeShareInput(input: string): SharedTimetable[] | null {
  const text = input.trim();
  if (!text) return null;
  const link = text.indexOf("#v=");
  const at = link < 0 ? text.indexOf("#") : link;
  const query = LINK_QUERY.exec(at < 0 ? text : text.slice(at + 1));
  return query && decodeShare(query[0]);
}

export function payloadFromLocation(): SharedTimetable[] | null {
  return decodeShareInput(window.location.hash);
}

export function linkHolder(
  link: readonly SharedTimetable[],
  profiles: readonly Profile[],
  active: ProfileName,
): ProfileName | null {
  const holders = profiles.filter((profile) => isKnownSharedProfile(link, [profile]));
  return (profileByName(holders, active) ?? holders[0])?.name ?? null;
}

// A link whose content a profile holds already imports nothing, it leads to that profile.
export function openedLink(
  link: SharedTimetable[] | null,
  profiles: readonly Profile[],
  active: ProfileName,
): { toImport: SharedTimetable[] | null; switchTo: ProfileName | null } {
  const holder = link && linkHolder(link, profiles, active);
  return { toImport: holder ? null : link, switchTo: holder === active ? null : holder };
}

// The fragment never reaches a server; `/s/` only brings the link preview of a
// shared timetable (`vite.config.ts`).
export function shareUrl(query: string): string {
  return `${appRoot()}s/#${query}`;
}

export type ShareLink = { query: string; url: string; tooLong: boolean };

// Not for App: it hashes every timetable of the profile, too slow for the first
// render.
export function shareLinkOf(profile: Profile | undefined): ShareLink | null {
  if (!profile || profile.timetables.length === 0) return null;
  const query = encodeShare(profile);
  return { query, url: shareUrl(query), tooLong: query.length > MAX_SHARE_LENGTH };
}

// With a catalog of one's own every one (user decision, 2026-12-22): the link does
// not carry its address.
export function timetablesToSend(
  profile: Profile,
  catalog: Catalog,
  ownCatalog: boolean,
): Timetable[] {
  return ownCatalog ? profile.timetables : timetablesOutsideCatalog(profile, catalog);
}

export function profileFileText(profile: Profile): string {
  return JSON.stringify(getProfileFile(profile), null, 2);
}
