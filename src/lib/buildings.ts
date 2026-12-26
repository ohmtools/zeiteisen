import { firstOf } from "./catalog/entries";
import type { Catalog } from "./model/catalog";
import { read } from "./model/checks";
import { type Location, LocationsSchema } from "./model/locations";

export function locationsIn({ index, files }: Catalog): Location[] {
  const file = firstOf("locations", index);
  return (file && read(LocationsSchema, files[file.path]?.data)) ?? [];
}

/** A room says it at its start, `"KA.101"`. Of a code that is there twice the last one counts. */
export function buildingOf(room: string, locations: Location[]) {
  const code = /^\s*([a-z]{2})\./i.exec(room)?.[1].toUpperCase();
  return locations.findLast((one) => one.code.toUpperCase() === code);
}
