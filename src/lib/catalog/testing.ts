import type { CatalogIndex } from "~/lib/model/catalog";
import { readIndex } from "./entries";

/** An index with these files, as a server sends it */
export const indexOf = (files: unknown[] | null | undefined): CatalogIndex => {
  const index = readIndex({ version: 1, files: files ?? [] });
  if (!index) throw new Error("no index");
  return index;
};

/** One with these timetables: path to hash */
export const indexOfTimetables = (hashes: Record<string, string>) =>
  indexOf(
    Object.entries(hashes).map(([path, hash]) => ({
      path,
      kind: "timetables",
      hash,
    })),
  );
