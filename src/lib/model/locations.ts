import * as v from "valibot";

import { address, filledText, record } from "./checks";

/** A building: `code` is what a room begins with. */
export interface Location {
  code: string;
  name?: string;
  mapsUrl?: string;
  siteUrl?: string;
}

/** [format] */
export const LocationsSchema: v.GenericSchema<unknown, Location[]> = v.pipe(
  record({
    locations: v.optional(
      v.array(
        record({
          code: filledText,
          name: v.optional(v.string()),
          mapsUrl: v.optional(address),
          siteUrl: v.optional(address),
        }),
      ),
      () => [],
    ),
  }),
  v.transform(({ locations }) => locations),
);

export const storedLocations = (locations: Location[]) => ({ locations });
