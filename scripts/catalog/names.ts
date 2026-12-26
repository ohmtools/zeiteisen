import { nameInFile, repaired } from "~/lib/model/naming";
import {
  FORBIDDEN_CHARACTERS,
  type NameProblem,
  wrongWith,
} from "~/lib/model/names";

const PROBLEMS: Record<NameProblem, string> = {
  empty: "is empty",
  nameHasForbiddenCharacters: `contains one of ${FORBIDDEN_CHARACTERS} or a control character`,
  nameEndsWithDot: "ends with a dot or space",
  nameReservedOnWindows: "is a reserved name on Windows",
  nameTooLong: "is too long",
};

/** What makes trouble on some system, or shows under another name than its file has */
export function problemsOf(path: string): string[] {
  const [folder, ...names] = path.split("/");
  const problems = names.flatMap((name) => {
    const problem = wrongWith(name);
    return problem ? [`"${name}" ${PROBLEMS[problem]}`] : [];
  });
  if (/[#%]/.test(path))
    problems.push(
      "contains # or %, app versions up to 2.2.31 cannot download it",
    );
  const name = nameInFile(path).normalize("NFC");
  const shown = repaired(name) || "Timetable";
  if (folder === "timetables" && shown !== name)
    problems.push(`the app names this timetable "${shown}"`);
  return problems.map((problem) => `${path}: ${problem}`);
}

/** Two that some systems cannot tell apart */
export function sameButForCase(paths: string[]): string[] {
  const first = new Map<string, string>();
  return paths.flatMap((path) => {
    const spelled = path.normalize("NFC").toLowerCase();
    const other = first.get(spelled);
    if (other) return [`${path} and ${other} differ only in case`];
    first.set(spelled, path);
    return [];
  });
}
