import { hashOf, inOrder } from "~/lib/model/hash";
import type { Entry } from "~/lib/model/profile";

/** What a link says of a timetable */
export interface Linked {
  /** Of its lessons */
  hash: string;
  /** Which of them are on; without it all */
  bits?: string;
}

/** [format] One bit a lesson in the hashed order, the first the highest of its byte: 1 is on */
function bitsOf(entries: Entry[]) {
  const bytes = new Uint8Array(Math.ceil(entries.length / 8));
  entries.forEach(({ isOn }, i) => {
    if (isOn) bytes[i >> 3] |= 128 >> (i & 7);
  });
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function linkedOf(entries: Entry[]): Linked {
  const hash = hashOf(entries.map(({ lesson }) => lesson));
  return entries.every(({ isOn }) => isOn)
    ? { hash }
    : { hash, bits: bitsOf(inOrder(entries)) };
}

/** Which of `count` lessons are on; `undefined`: the bits are not for so many, a link was cut off. */
export function selectionIn(bits: string | undefined, count: number) {
  if (bits === undefined) return Array.from({ length: count }, () => true);
  let bytes: string;
  try {
    bytes = atob(bits.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    return undefined;
  }
  return bytes.length === Math.ceil(count / 8)
    ? Array.from(
        { length: count },
        (_, i) => !!(bytes.charCodeAt(i >> 3) & (128 >> (i & 7))),
      )
    : undefined;
}
