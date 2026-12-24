// Names become file names (.profile, .timetable, .ics) and have to be valid on Windows, Linux,
// Android and iOS (user decision). Windows and FAT set the rule.
// oxlint-disable-next-line no-control-regex
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/u;
// oxlint-disable-next-line no-control-regex
const FORBIDDEN_RUNS = /[<>:"/\\|?*\u0000-\u001f\u007f]+/gu;

export const FORBIDDEN_CHARS = '< > : " / \\ | ? *';

// CONIN$ and CONOUT$ were added later, without a migration (user decision).
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)$/iu;

// The 255 bytes of a file name, less ".timetable".
export const MAX_NAME_BYTES = 245;

export type NameProblem = "empty" | "chars" | "end" | "reserved" | "long";

const bytes = (text: string) => new TextEncoder().encode(text).length;

const characters = (text: string): Iterable<string> =>
  typeof Intl.Segmenter === "function"
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
        (one) => one.segment,
      )
    : text;

function cutToBytes(text: string, max: number): string {
  if (bytes(text) <= max) return text;
  let kept = "";
  let size = 0;
  for (const char of characters(text)) {
    size += bytes(char);
    if (size > max) break;
    kept += char;
  }
  return kept;
}

function isReserved(name: string): boolean {
  return RESERVED.test(name.split(".")[0].trimEnd());
}

export function normalizeName(name: string): string {
  return name.normalize("NFC").trim();
}

function nameKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}

export function nameProblem(name: string): NameProblem | null {
  if (!name) return "empty";
  if (FORBIDDEN.test(name)) return "chars";
  if (/[. ]$/u.test(name)) return "end";
  if (isReserved(name)) return "reserved";
  if (bytes(name) > MAX_NAME_BYTES) return "long";
  return null;
}

export function cleanName(name: string, fallback: string): string {
  let clean = name.normalize("NFC").replace(FORBIDDEN_RUNS, "-").trim();
  const trimEnd = () => {
    clean = clean.replace(/[. ]+$/u, "");
  };
  trimEnd();
  if (isReserved(clean)) clean = clean.replace(/^[^.]*/u, (stem) => stem.trimEnd() + "_");
  if (bytes(clean) > MAX_NAME_BYTES) {
    clean = cutToBytes(clean, MAX_NAME_BYTES);
    trimEnd();
  }
  return clean || fallback;
}

export function uniqueName(taken: Iterable<string>, wanted: string): string {
  const names = new Set([...taken].map(nameKey));
  if (!names.has(nameKey(wanted))) return wanted;
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`;
    const candidate = cutToBytes(wanted, MAX_NAME_BYTES - bytes(suffix)) + suffix;
    if (!names.has(nameKey(candidate))) return candidate;
  }
}

export function uniqueNames(taken: Iterable<string>, wanted: readonly string[]): string[] {
  const names = [...taken];
  return wanted.map((one) => {
    const name = uniqueName(names, one);
    names.push(name);
    return name;
  });
}

export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

const FILE_EXTENSIONS = [".timetable", ".profile", ".json"];

export function nameFromFile(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const extension = FILE_EXTENSIONS.find((one) => file.endsWith(one));
  return extension ? file.slice(0, -extension.length) : file;
}
