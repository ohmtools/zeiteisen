import type { Day } from "~/lib/days";

/** When a clock in Nuremberg shows this. An hour that is there twice is the first one. */
export const inBerlin = (day: Day, minutes: number) =>
  Temporal.PlainDate.from(day)
    .toPlainDateTime({ hour: Math.floor(minutes / 60), minute: minutes % 60 })
    .toZonedDateTime("Europe/Berlin")
    .toInstant();
