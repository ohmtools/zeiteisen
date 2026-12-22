import type { Catalog } from "@/lib/primitives/catalog";
import { timetableHasUpdate, type Timetable } from "@/lib/primitives/timetable";

export type CatalogStatus =
  | "own"
  | "current"
  | "update"
  | "gone"
  | "loading"
  | "unreachable"
  | "ignored";

export type CatalogAnswer = "waiting" | "ok" | "failed";

export function catalogStatus(
  timetable: Timetable,
  catalog: Catalog,
  { online, ignored, answer }: { online: boolean; ignored: boolean; answer: CatalogAnswer },
): CatalogStatus {
  if (timetable.origin.kind !== "catalog") return "own";
  if (ignored) return "ignored";
  if (!online) return "unreachable";
  if (catalog.entryOf(timetable.origin)) {
    return timetableHasUpdate(timetable, catalog) ? "update" : "current";
  }
  // The index kept from last time may be older than the timetable.
  if (answer === "waiting") return "loading";
  return answer === "ok" ? "gone" : "unreachable";
}
