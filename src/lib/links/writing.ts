import type { Profile } from "~/lib/model/profile";
import { type Linked, linkedOf } from "./linked";

/** Chat apps cut off what is longer. */
const LONGEST = 1500;

/** As a link writes it */
export const textOf = ({ hash, bits }: Linked) =>
  bits === undefined ? hash : `${hash}.${bits}`;

/**
 * [format] The version ends it: programs that find a link in a text leave a - or _ out at its end, and one that
 * was cut off is no link any more. `root`: the app's address up to the last `/`. A profile without timetables has no link.
 */
export const linkOf = ({ timetables }: Profile, root: string) =>
  timetables.length
    ? `${root}s/#${[
        ...timetables.map(({ entries }) => `t=${textOf(linkedOf(entries))}`),
        "v=1",
      ].join("&")}`
    : undefined;

export const isTooLong = (link: string) =>
  link.length - link.indexOf("#") - 1 > LONGEST;
