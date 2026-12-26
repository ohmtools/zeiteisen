import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Semester } from "~/lib/model/semester";
import { clockText } from "~/lib/time/labels";
import { createDates } from "./dates";
import { leadOf } from "./leads";
import { type ClassPiece, linesOf } from "./read";
import { chipOf, noticeOf } from "./say";
import { inBoth, placeName, planOf, SEMESTER } from "./testing";

interface Given {
  plan: string;
  text: string;
  today: Day;
  shown?: string;
  dates?: Semester | null;
}

const { cases } = reference<Given, object[]>("notes-links");

const STATES = {
  found: "found",
  off: "switched off",
  elsewhere: "another profile",
  gone: "gone",
};

function saidOf(
  { shown, plan, today, dates: semester = SEMESTER }: Given,
  text: string,
  { link }: ClassPiece,
) {
  const profiles = planOf(plan);
  const open = profiles.find(({ name }) => name === shown) ?? profiles[0];
  const dates = createDates(semester, today);
  const lead = leadOf(link, open, profiles, dates, today);
  const { de, en } = inBoth((say) => chipOf(link, lead, today, say));
  return {
    link: text,
    state: STATES[lead.kind],
    ...(lead.kind !== "gone" && {
      class: placeName(lead.held),
      date: lead.date.day,
      time: clockText(lead.date.start),
    }),
    ...(lead.kind === "elsewhere" && { profile: lead.profile }),
    ...(lead.kind === "gone" && {
      relink: lead.instead.map(({ link, detail }) => ({ text: link, detail })),
    }),
    chip: {
      name: de.name,
      ...(de.kinds.length && { kinds: de.kinds.join(", ") }),
      ...(de.group && { group: de.group }),
      ...(de.isRepeated && { every: true }),
      ...(de.dates && { dates: { de: de.dates, en: en.dates } }),
      ...(de.isPast && { past: true }),
    },
    ...(lead.kind !== "found" && {
      notice: inBoth((say) => noticeOf(link, lead, say)),
    }),
  };
}

it.each(cases)("$name", ({ given, expected }) => {
  const said = linesOf(given.text).flatMap(({ text, pieces }) =>
    pieces
      .filter((piece) => piece.kind === "class")
      .map((piece) => saidOf(given, text.slice(piece.from, piece.to), piece)),
  );
  expect(said).toEqual(expected);
});
