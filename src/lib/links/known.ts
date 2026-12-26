import type { Profile } from "~/lib/model/profile";
import { type Linked, linkedOf } from "./linked";
import { textOf } from "./writing";

const contentOf = (linked: Linked[]) => linked.map(textOf).sort().join("&");

/** The profile that holds just what a link says, under whatever names. `open` goes before the others. */
export function profileOf(
  linked: Linked[],
  profiles: Profile[],
  open: Profile | undefined,
) {
  const content = contentOf(linked);
  return [...(open ? [open] : []), ...profiles].find(
    ({ timetables }) =>
      timetables.length === linked.length &&
      contentOf(timetables.map(({ entries }) => linkedOf(entries))) === content,
  );
}
