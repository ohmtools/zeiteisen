import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Semester } from "~/lib/model/semester";
import { lesson, profile, timetable } from "~/lib/model/testing";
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

it("a class that can take a link's place is offered once, however its umlauts are stored", () => {
  const plan = profile("Plan A", [
    timetable(
      "Eigene",
      ["Übung", "Übung".normalize("NFD")].map((name) =>
        lesson(name, { kinds: ["SU"] }),
      ),
    ),
  ]);
  const today = "2026-10-25";
  const dates = createDates(SEMESTER, today);
  for (const text of [
    "@[2026-10-26 07:00 Übung Pr]",
    "@[2026-10-26+ Übung Pr]",
  ]) {
    const [{ pieces }] = linesOf(text);
    const { link } = pieces.find((piece) => piece.kind === "class")!;
    const lead = leadOf(link, plan, [plan], dates, today);
    expect(lead.kind === "gone" && lead.instead, text).toHaveLength(1);
  }
});
