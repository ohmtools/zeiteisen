import { undatedIn, undatedText } from "~/lib/calendar/entries";
import { calendarFile } from "~/lib/calendar/file";
import type { Period } from "~/lib/calendar/period";
import { saveFile } from "~/lib/export/save-file";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import { textsOf } from "~/state/language";
import { sayTime } from "~/state/say-time";

const text = textsOf(data);

export async function saveCalendar(
  profile: Profile,
  semester: Semester | null,
  period: Period,
) {
  const file = await calendarFile(profile, semester, period, sayTime);
  if (file) {
    saveFile(file, "text/calendar");
    toast.success(text("calendarSaved", { count: file.count }));
  } else toast.error(text("calendarEmpty"));
  const undated = undatedIn(profile.timetables);
  if (undated.length)
    toast.warning(text("calendarUndated", { count: undated.length }), {
      description: text("calendarUndatedHint", {
        count: undated.length,
        classes: undatedText(undated, sayTime),
      }),
    });
}
