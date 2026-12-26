import { createContext, useContext } from "solid-js";

import type { Semester } from "~/lib/model/semester";

import type { Some } from "./app";
import { createCatalog } from "./catalog";
import { createNotes } from "./notes";
import type { Open } from "./open";
import { createOwnFiles } from "./own-files";
import { createPicks } from "./picks";
import type { Profiles } from "./profiles";
import type { Stored } from "./stored";

interface Shared {
  dates: Stored<Semester | null>;
  profiles: Pick<Profiles, "open" | "change">;
  open: Pick<Open, "panels">;
  dim: (some?: Some) => void;
}

/** What the first picture does without: made by `Later.tsx`, there from `app.later()` on */
export function createLater({ dates, profiles, open, dim }: Shared) {
  const ownFiles = createOwnFiles();
  return {
    ownFiles,
    notes: createNotes(),
    picks: createPicks({ profiles, open, dim }),
    catalog: createCatalog({
      dates,
      timetables: () => profiles.open().timetables,
      own: ownFiles,
    }),
  };
}

export type Later = ReturnType<typeof createLater>;

export const LaterContext = createContext<Later>();

/** For all that `Later.tsx` shows. The first load asks `app.later()`, which is `undefined` before. */
export const useLater = () => useContext(LaterContext);
