import type { CatalogIndex, CatalogMode } from "~/lib/model/catalog";
import type { Timetable } from "~/lib/model/profile";
import { updateFor } from "~/lib/updates";
import { entryOf } from "./entries";

/** `url`: the user's own address, `null` for the app's catalog */
export interface Setting {
  mode: CatalogMode;
  url: string | null;
}

export const isSameSetting = (one: Setting, other: Setting) =>
  one.mode === other.mode && one.url === other.url;

/** Whether a change takes away what the old catalog brought */
export const dropsCatalog = (before: Setting, after: Setting) =>
  before.url !== after.url ||
  (after.mode === "ignore" && before.mode !== "ignore");

/** The last answer since the app was opened: of which address, and whether it was an index */
export interface Asked {
  url: string | null;
  ok: boolean;
}

const answerOf = ({ url }: Setting, asked: Asked | null) =>
  asked?.url === url ? asked : null;

/** Whether timetables are still looked for. `isAsking`: a new index is on its way. */
export const isSearching = (
  setting: Setting,
  asked: Asked | null,
  isAsking = false,
) => setting.mode !== "ignore" && (isAsking || !answerOf(setting, asked));

/**
 * Whether to say that the catalog cannot be reached. A site without one looks the same, so that is said
 * of the user's own address alone.
 */
export const isUnreachable = (
  setting: Setting,
  asked: Asked | null,
  index: CatalogIndex | null,
) =>
  setting.mode !== "ignore" &&
  setting.url !== null &&
  answerOf(setting, asked)?.ok === false &&
  !index;

export type Standing =
  /** No catalog behind it */
  | "own"
  | "ignored"
  | "unreachable"
  | "current"
  | "update"
  | "loading"
  /** The catalog itself has said that it is not there any more. */
  | "gone";

export function standingOf(
  timetable: Pick<Timetable, "origin" | "rejected">,
  /** Of the timetable */
  hash: string,
  catalog: {
    setting: Setting;
    isOnline: boolean;
    index: CatalogIndex | null;
    asked: Asked | null;
  },
): Standing {
  const { setting, isOnline, index } = catalog;
  if (timetable.origin.kind === "local") return "own";
  if (setting.mode === "ignore") return "ignored";
  if (!isOnline) return "unreachable";
  if (entryOf(timetable.origin, index))
    return updateFor(timetable, hash, index) ? "update" : "current";
  const answer = answerOf(setting, catalog.asked);
  if (!answer) return "loading";
  return answer.ok ? "gone" : "unreachable";
}
