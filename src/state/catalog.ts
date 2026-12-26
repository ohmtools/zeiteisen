import type { Accessor } from "solid-js";

import type { CatalogIndex } from "~/lib/model/catalog";
import { CATALOG } from "~/lib/storage";

import { createStored } from "./stored";

export interface CatalogState {
  index: Accessor<CatalogIndex | null>;
}

/** Stand-in until *exchange* writes it */
export function createCatalog(): CatalogState {
  const stored = createStored(CATALOG);
  return { index: () => stored.value().index };
}
