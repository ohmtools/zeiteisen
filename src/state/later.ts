import { createContext, useContext } from "solid-js";

import { createCatalog } from "./catalog";
import { createNotes } from "./notes";
import { createOwnFiles } from "./own-files";

/** What the first picture does without: made by `Later.tsx`, there from `app.later()` on */
export const createLater = () => ({
  ownFiles: createOwnFiles(),
  notes: createNotes(),
  catalog: createCatalog(),
});

export type Later = ReturnType<typeof createLater>;

export const LaterContext = createContext<Later>();

/** For all that `Later.tsx` shows. The first load asks `app.later()`, which is `undefined` before. */
export const useLater = () => useContext(LaterContext);
