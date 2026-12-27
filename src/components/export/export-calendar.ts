import type { Period } from "~/lib/calendar/period";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import { textsOf } from "~/state/language";

const text = textsOf(data);

let presses = 0;

/** Comes with the press, as it weighs much. A text can be too long for the browser, too. */
export async function exportCalendar(
  profile: Profile,
  semester: Semester | null,
  period: Period,
) {
  const own = ++presses;
  try {
    const { saveCalendar } = await import("./save-calendar");
    // Pressed again meanwhile: the last one saves.
    if (own !== presses) return;
    await saveCalendar(profile, semester, period);
  } catch {
    if (own === presses) toast.error(text("calendarFailed"));
  }
}
