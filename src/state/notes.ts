import type { Accessor } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import type { Profile } from "~/lib/model/profile";
import { NOTES } from "~/lib/storage";

import { createStored } from "./stored";

export interface Notes {
  text: Accessor<string>;
  /** Whether the notes link to it */
  isMentioned: Accessor<(meeting: Meeting) => boolean>;
  /**
   * To call after a class of this profile was edited or its timetable updated, with all profiles as they
   * were before: the links go along, and a message says so.
   */
  follow: (before: Profile[], profile: string) => void;
  /**
   * To call after something was deleted, with all profiles as they were before: the line for your message
   * that counts the links which lead nowhere now, `undefined` if there are none.
   */
  lostSince: (before: Profile[]) => string | undefined;
}

/** Stand-in, with the interface as it stays */
export function createNotes(): Notes {
  const stored = createStored(NOTES);
  return {
    text: stored.value,
    isMentioned: () => () => false,
    follow: () => {},
    lostSince: () => undefined,
  };
}
