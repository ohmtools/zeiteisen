import { m } from "@/i18n";
import { downloadText, safeFilename } from "@/lib/download";
import { toast } from "@/lib/ohmtools/toast";
import type { SemesterDates } from "@/lib/primitives/meta";
import type { DateRange } from "@/lib/primitives/occurrence";
import type { Catalog } from "@/lib/primitives/catalog";
import { getProfileFile, timetablesOutsideCatalog, type Profile } from "@/lib/primitives/profile";
import type { Timetable } from "@/lib/primitives/timetable";
import { encodeShare, MAX_SHARE_LENGTH, shareUrl } from "@/lib/share";
import { subjectLabel } from "@/lib/subjects";
import { limit } from "@/lib/upload";

export type ShareLink = { query: string; url: string; tooLong: boolean };

// Hashes every timetable of the profile, too slow for the first render.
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

export function downloadProfile(profile: Profile): void {
  downloadText(`${safeFilename(profile.name)}.profile`, profileFileText(profile));
  toast.success(m.toast_json_saved());
}

async function saveCalendar(
  profile: Profile,
  dates: SemesterDates | null,
  range: DateRange,
  lecture: boolean,
): Promise<void> {
  const { icsFile, lectureExportRange, undatedClasses } = await import("@/lib/ics");
  const span = lecture ? lectureExportRange(profile.timetables, range) : range;
  const { file, error } = icsFile(profile.timetables, dates, span, profile.name);
  if (error !== null) {
    toast.error(m.toast_ics_failed());
    return;
  }
  if (file) {
    downloadText(file.filename, file.text, "text/calendar");
    toast.success(m.toast_ics_saved({ count: file.count }));
  } else {
    toast.error(m.toast_ics_empty());
  }
  const undated = [...new Set(undatedClasses(profile.timetables).map(subjectLabel))];
  if (undated.length > 0) {
    toast.warning(m.toast_ics_undated({ count: undated.length }), {
      description: m.toast_ics_undated_hint({ classes: limit(undated).join(", ") }),
    });
  }
}

// `lecture`: the range is the lecture period, not one the user typed.
export async function downloadCalendar(
  profile: Profile,
  dates: SemesterDates | null,
  range: DateRange,
  lecture: boolean,
): Promise<void> {
  try {
    await saveCalendar(profile, dates, range, lecture);
  } catch {
    toast.error(m.toast_ics_failed());
  }
}
