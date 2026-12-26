import { undatedIn, undatedText } from "~/lib/calendar/entries";
import { calendarFile } from "~/lib/calendar/file";
import type { Period } from "~/lib/calendar/period";
import { saveFile } from "~/lib/export/save-file";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { toast } from "~/lib/ohmtools/toasts";
import time from "~/lib/texts/time.json";
import timeLate from "~/lib/texts/time-late.json";
import { textsOf } from "~/state/language";

const say = textsOf({ ...time, ...timeLate });

export async function saveCalendar(
  profile: Profile,
  semester: Semester | null,
  period: Period,
) {
  const file = await calendarFile(profile, semester, period, say);
  if (file) {
    saveFile(file, "text/calendar");
    toast.success(say("calendarSaved", { count: file.count }));
  } else toast.error(say("calendarEmpty"));
  const undated = undatedIn(profile.timetables);
  if (undated.length)
    toast.warning(say("calendarUndated", { count: undated.length }), {
      description: say("calendarUndatedHint", {
        classes: undatedText(undated, say),
      }),
    });
}
