import { m } from "@/i18n";
import { cleanName, FORBIDDEN_CHARS, nameProblem, uniqueNames } from "@/lib/primitives/name";

export function nameProblemText(name: string): string | null {
  switch (nameProblem(name)) {
    case null:
    case "empty":
      return null;
    case "chars":
      return m.name_invalid_chars({ chars: FORBIDDEN_CHARS });
    case "end":
      return m.name_invalid_end();
    case "reserved":
      return m.name_invalid_reserved({ name });
    case "long":
      return m.name_invalid_long();
  }
}

export function cleanTimetableName(name: string): string {
  return cleanName(name, m.timetable_default_name());
}

export function withCleanName<T extends { name: string }>(timetable: T): T {
  return { ...timetable, name: cleanTimetableName(timetable.name) };
}

export function withCleanNames<T extends { name: string }>(timetables: readonly T[]): T[] {
  const names = uniqueNames(
    [],
    timetables.map((timetable) => cleanTimetableName(timetable.name)),
  );
  return timetables.map((timetable, i) =>
    names[i] === timetable.name ? timetable : { ...timetable, name: names[i] },
  );
}
