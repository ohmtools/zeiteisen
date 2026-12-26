// A name becomes a file's name, so Windows, Linux, Android and iOS have to take it.

/** Two names that differ in this are the same to people and to most file systems. */
const spelled = (name: string) => name.normalize("NFC").toLowerCase();

export const sameName = (a: string, b: string) => spelled(a) === spelled(b);

/** Without those whose name an earlier one has */
export function eachNameOnce<T extends { name: string }>(named: T[]): T[] {
  const seen = new Set<string>();
  return named.filter(({ name }) => seen.size < seen.add(spelled(name)).size);
}

/** A typed name, as it is judged and kept */
export const typedName = (text: string) => text.normalize("NFC").trim();

export const MOST_BYTES = 245;
export const bytesOf = (text: string) => new TextEncoder().encode(text).length;

/** As a message shows them; control characters cannot be shown. */
export const FORBIDDEN_CHARACTERS = '< > : " / \\ | ? *';

export type NameProblem =
  | "empty"
  | "nameHasForbiddenCharacters"
  | "nameEndsWithDot"
  | "nameReservedOnWindows"
  | "nameTooLong";

/** The first thing that is wrong, a key of the texts but for `"empty"`, which says nothing */
export function wrongWith(name: string): NameProblem | undefined {
  if (!name) return "empty";
  // oxlint-disable-next-line no-control-regex
  if (/[<>:"/\\|?*\0-\x1f\x7f]/.test(name)) return "nameHasForbiddenCharacters";
  if (/[. ]$/.test(name)) return "nameEndsWithDot";
  if (
    /^(?:con|prn|aux|nul|(?:com|lpt)[\d¹²³]|con(?:in|out)\$) *(?:\.|$)/i.test(
      name,
    )
  )
    return "nameReservedOnWindows";
  if (bytesOf(name) > MOST_BYTES) return "nameTooLong";
}
