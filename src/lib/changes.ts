import { m } from "@/i18n";
import type { SubjectChange } from "@/lib/primitives/diff";
import { groupName } from "@/lib/primitives/group";
import type { Subject } from "@/lib/primitives/subject";
import { dayName, repeatTypeName, timeRangeLabel } from "@/lib/subjects";

export function classHead(subject: Subject): string {
  const group = subject.group ? ` · ${groupName(subject.group)}` : "";
  return `${subject.name} · ${subject.kind.join(", ")}${group}`;
}

const or = (text: string | undefined) => (text ? text : "–");

export function changeLines({ before, after, fields }: SubjectChange): string[] {
  const a = before.repeat;
  const b = after.repeat;
  return fields.map((field) => {
    switch (field) {
      case "repeat":
        return m.update_change_repeat({ from: repeatTypeName(a.type), to: repeatTypeName(b.type) });
      case "dates":
        return m.update_change_dates();
      case "note":
        return m.update_change_note();
      case "onDemand":
        return m.update_change_on_demand();
      case "degreeProgram":
        return m.update_change_degree({
          from: or(before.degreeProgram),
          to: or(after.degreeProgram),
        });
    }
    if (a.type === "I" || b.type === "I") return "";
    switch (field) {
      case "day":
        return m.update_change_day({ from: dayName(a.day), to: dayName(b.day) });
      case "time":
        return m.update_change_time({ from: timeRangeLabel(a), to: timeRangeLabel(b) });
      case "location":
        return m.update_change_location({ from: or(a.location), to: or(b.location) });
      case "professor":
        return m.update_change_professor({ from: or(a.professor), to: or(b.professor) });
    }
  });
}
