import type { Accessor } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import { NOTES } from "~/lib/storage";

import { createStored } from "./stored";

export interface Notes {
  text: Accessor<string>;
  /** Whether the notes link to it */
  isMentioned: Accessor<(meeting: Meeting) => boolean>;
}

/** Stand-in until *notes* writes it */
export function createNotes(): Notes {
  const stored = createStored(NOTES);
  return { text: stored.value, isMentioned: () => () => false };
}
