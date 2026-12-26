import { ownAddress } from "~/lib/catalog/addresses";

import { appCatalog, type CatalogState } from "./catalog";

/** Where the user's own catalog is, `null`: it is the app's. */
export const ownAddressOf = ({ setting }: Pick<CatalogState, "setting">) =>
  ownAddress(setting().url, appCatalog());
