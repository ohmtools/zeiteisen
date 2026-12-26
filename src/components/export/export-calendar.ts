import type { Period } from "~/lib/calendar/period";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { toast } from "~/lib/ohmtools/toasts";
import timeLate from "~/lib/texts/time-late.json";
import { textsOf } from "~/state/language";

const text = textsOf(timeLate);

/** Comes with the press, as it weighs much. A text can be too long for the browser, too. */
export async function exportCalendar(
  profile: Profile,
  semester: Semester | null,
  period: Period,
) {
  try {
    const { saveCalendar } = await import("./save-calendar");
    await saveCalendar(profile, semester, period);
  } catch {
    toast.error(text("calendarFailed"));
  }
}
