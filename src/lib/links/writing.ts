import type { Profile } from "~/lib/model/profile";
import { type Linked, linkedOf } from "./linked";

/** Chat apps cut off what is longer. */
const LONGEST = 1500;

/** As a link writes it */
export const textOf = ({ hash, bits }: Linked) =>
  bits === undefined ? hash : `${hash}.${bits}`;

/** [format] `root`: the app's address up to the last `/`. A profile without timetables has no link. */
export const linkOf = ({ timetables }: Profile, root: string) =>
  timetables.length
    ? [
        `${root}s/#v=1`,
        ...timetables.map(({ entries }) => `t=${textOf(linkedOf(entries))}`),
      ].join("&")
    : undefined;

export const isTooLong = (link: string) =>
  link.length - link.indexOf("#") - 1 > LONGEST;
