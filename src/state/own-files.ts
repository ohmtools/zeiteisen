import { withLoaded } from "~/lib/files/degree-names";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import { sameName } from "~/lib/model/names";
import type { Location } from "~/lib/model/locations";
import { followList, putBack } from "~/lib/put-back";
import { DEGREES, LOCATIONS } from "~/lib/storage";

import { createStored } from "./stored";

const PROGRAMS = "degree programs";

/** The user's own locations and degree programs, which replace the catalog's. Whose the dates are knows the catalog. */
export function createOwnFiles() {
  const locations = createStored(LOCATIONS);
  const degreePrograms = createStored(DEGREES, (before, found) => {
    followList(PROGRAMS, before, found);
    return found;
  });
  return {
    /** `null`: none */
    locations: locations.value,
    setLocations: (next: Location[] | null) => locations.change(() => next),
    degreePrograms: degreePrograms.value,
    /** They replace those of their name. */
    addDegreePrograms: (loaded: DegreeProgram[]) =>
      degreePrograms.change((own) => {
        const next = withLoaded(own, loaded);
        // Those that are replaced leave their place: the new ones stand at the end.
        const kept = own.filter((program) => next.includes(program));
        followList(PROGRAMS, own, kept);
        return next;
      }),
    removeDegreePrograms: (gone: DegreeProgram[]) =>
      degreePrograms.change((own) => {
        const left = own.filter(
          ({ name }) => !gone.some((program) => program.name === name),
        );
        followList(PROGRAMS, own, left);
        return left;
      }),
    /** What was removed `before`. `false`: others have their names by now, there is none to bring back. */
    returnDegreePrograms(gone: DegreeProgram[], before: DegreeProgram[]) {
      const now = degreePrograms.latest();
      const missing = gone.filter(({ name }) =>
        now.every((one) => !sameName(one.name, name)),
      );
      if (!missing.length) return false;
      const next = missing.reduce(
        (all, one) => putBack(PROGRAMS, all, one, before),
        now,
      );
      degreePrograms.change(() => next);
      return true;
    },
    /** `false`: others are there by now. */
    returnLocations(gone: Location[]) {
      if (locations.latest()) return false;
      locations.change(() => gone);
      return true;
    },
  };
}

export type OwnFiles = ReturnType<typeof createOwnFiles>;
