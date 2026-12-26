import type { Profile, Timetable } from "~/lib/model/profile";

export const timetableIn = (profile: Profile, name: string) =>
  profile.timetables.find((one) => one.name === name);

/** `next` takes the place of `timetable`. */
export const withTimetable = (
  profile: Profile,
  timetable: Timetable,
  next: Timetable,
): Profile => ({
  ...profile,
  timetables: profile.timetables.map((one) => (one === timetable ? next : one)),
});
