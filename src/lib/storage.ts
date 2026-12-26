import * as v from "valibot";

import {
  type Catalog,
  CatalogAddressSchema,
  type CatalogMode,
  CatalogModeSchema,
  CatalogSchema,
  type Sources,
  SourcesSchema,
} from "./model/catalog";
import {
  type DegreeProgram,
  DegreeProgramsSchema,
  storedDegreePrograms,
} from "./model/degree-programs";
import {
  type Location,
  LocationsSchema,
  storedLocations,
} from "./model/locations";
import { CATALOG_KEY, type Form, json } from "./storage-first";

export * from "./storage-first";

/** The user's own. `null`: none */
export const LOCATIONS = json<Location[] | null>(
  "tt.locations.v1",
  v.nullable(LocationsSchema),
  null,
  (locations) => locations && storedLocations(locations),
);

/** The user's own */
export const DEGREES = json<DegreeProgram[]>(
  "tt.degrees.v1",
  DegreeProgramsSchema,
  [],
  storedDegreePrograms,
);

export const SOURCES = json<Sources>("tt.sources.v1", SourcesSchema, {
  dates: null,
  datesManual: false,
});

export const CATALOG_MODE = json<CatalogMode>(
  "tt.catalogmode.v1",
  CatalogModeSchema,
  "auto",
);

/** `null`: the app's own catalog */
export const CATALOG_URL = json<string | null>(
  "tt.catalogurl.v1",
  v.nullable(CatalogAddressSchema),
  null,
);

export const CATALOG = json<Catalog>(CATALOG_KEY, CatalogSchema, {
  index: null,
  files: {},
});

/** Whether the hint to install was seen on iOS */
export const IOS_HINT: Form<boolean> = {
  key: "tt.ioshint.v1",
  read: (text) => text === "shown",
  write: (isSeen) => (isSeen ? "shown" : ""),
};
