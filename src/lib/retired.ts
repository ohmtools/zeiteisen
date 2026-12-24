import { NOTES_STRIP_KEY } from "@/lib/primitives/storage";

// The notes strip's height and folding: the notes panel took its place, with nothing
// to carry over (user decision).
const RETIRED_KEYS = [NOTES_STRIP_KEY] as const;

type Store = Pick<Storage, "getItem" | "removeItem">;

export function dropRetiredKeys(store?: Store): void {
  try {
    const target = store ?? globalThis.localStorage;
    for (const key of RETIRED_KEYS) {
      if (target.getItem(key) !== null) target.removeItem(key);
    }
  } catch {}
}
