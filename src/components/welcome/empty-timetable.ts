import { emptyTimetable, timetablesAdded } from "~/lib/profiles/steps";
import groups from "~/lib/texts/groups.json";
import type { App } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(groups);

export function addEmptyTimetable({ profiles, open }: App) {
  profiles.change(timetablesAdded([emptyTimetable(text("newTimetableName"))]));
  open.panels.show("groups", { still: true });
}
