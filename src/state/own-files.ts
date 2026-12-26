import { withLoaded } from "~/lib/files/degree-names";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import type { Location } from "~/lib/model/locations";
import { DEGREES, LOCATIONS } from "~/lib/storage";

import { createStored } from "./stored";

/** The user's own locations and degree programs, which replace the catalog's. Whose the dates are knows the catalog. */
export function createOwnFiles() {
  const locations = createStored(LOCATIONS);
  const degreePrograms = createStored(DEGREES);
  return {
    /** `null`: none */
    locations: locations.value,
    setLocations: (next: Location[] | null) => locations.change(() => next),
    degreePrograms: degreePrograms.value,
    /** They replace those of their name. */
    addDegreePrograms: (loaded: DegreeProgram[]) =>
      degreePrograms.change((own) => withLoaded(own, loaded)),
    removeDegreeProgram: (name: string) =>
      degreePrograms.change((own) => own.filter((one) => one.name !== name)),
    removeDegreePrograms: () => degreePrograms.change(() => []),
  };
}

export type OwnFiles = ReturnType<typeof createOwnFiles>;
