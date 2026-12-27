// A name becomes a file's name, so Windows, Linux, Android and iOS have to take it.

/**
 * For subjects, degree programs, rooms and lecturers, where the case counts: some files hold an umlaut in two
 * parts. Only to compare: what is stored, hashed or written stays as it came.
 */
export const composed = (text: string) => text.normalize("NFC");

/** Without those that an earlier one is the same as */
export function eachTextOnce(texts: string[]) {
  const seen = new Set<string>();
  return texts.filter((text) => seen.size < seen.add(composed(text)).size);
}

/**
 * For what is typed, searched, linked to or a file's name, where the case does not count: two names that differ
 * in this are the same to people and to most file systems.
 */
export const spelled = (name: string) => composed(name).toLowerCase();

export const sameName = (a: string, b: string) => spelled(a) === spelled(b);

/** Without those whose name an earlier one has */
export function eachNameOnce<T extends { name: string }>(named: T[]): T[] {
  const seen = new Set<string>();
  return named.filter(({ name }) => seen.size < seen.add(spelled(name)).size);
}

/** Such as the marks of direction that come along with copied text */
const NOTHING_TO_SEE = /^[\s\p{Default_Ignorable_Code_Point}]*$/u;

/** A typed name, as it is judged and kept */
export const typedName = (text: string) =>
  NOTHING_TO_SEE.test(text) ? "" : composed(text).trim();

export const MOST_BYTES = 245;
export const bytesOf = (text: string) => new TextEncoder().encode(text).length;

/** As a message shows them; control characters cannot be shown. */
export const FORBIDDEN_CHARACTERS = '< > : " / \\ | ? *';

// oxlint-disable-next-line no-control-regex
export const FORBIDDEN = /[<>:"/\\|?*\0-\x1f\x7f]+/g;

/** On Windows, whatever follows the first dot */
export const RESERVED =
  /^(con|prn|aux|nul|(?:com|lpt)[\d¹²³]|con(?:in|out)\$) *(?=\.|$)/i;

export type NameProblem =
  | "empty"
  | "nameHasForbiddenCharacters"
  | "nameEndsWithDot"
  | "nameReservedOnWindows"
  | "nameTooLong";

/** The first thing that is wrong, a key of the texts but for `"empty"`, which says nothing */
export function wrongWith(name: string): NameProblem | undefined {
  if (!name) return "empty";
  if (name.search(FORBIDDEN) >= 0) return "nameHasForbiddenCharacters";
  if (/[. ]$/.test(name)) return "nameEndsWithDot";
  if (RESERVED.test(name)) return "nameReservedOnWindows";
  if (bytesOf(name) > MOST_BYTES) return "nameTooLong";
}
