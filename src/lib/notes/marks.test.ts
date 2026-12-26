import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { gridOf } from "~/lib/grid/grid";
import { createDates } from "./dates";
import { leadOf } from "./leads";
import { isOnScreen, meansAny, mentionsOf } from "./marks";
import { classLinksIn, linesOf } from "./read";
import { placeName, planOf, SEMESTER } from "./testing";

const { cases } = reference<
  { plan: string; text: string; view: Day | "general"; today: Day },
  { marked: string[]; lines: Record<string, object[]>; press: unknown[] }
>("notes-marks");

/** All blocks of a view, by the order of the lists */
const blocksOf = (plan: string, shown: Day | "general") =>
  Object.values(
    gridOf(
      planOf(plan)[0].timetables,
      shown === "general"
        ? { view: "general", filter: "all" }
        : { view: "week", week: shown, semester: SEMESTER },
    ).columns,
  )
    .flat()
    .sort((a, b) => a.place - b.place);

it.each(cases)("$name", ({ given, expected }) => {
  const { plan, text, today } = given;
  const view = given.view === "general" ? "general" : "week";
  const blocks = blocksOf(plan, given.view);
  const lines = linesOf(text);
  const links = classLinksIn(lines);
  const marked = blocks.filter(meansAny(links, view));
  expect([...new Set(marked.map(placeName))]).toEqual(expected.marked);
  expect(
    Object.fromEntries(
      marked.map((block) => [placeName(block), mentionsOf(lines, block, view)]),
    ),
  ).toEqual(expected.lines);

  const profiles = planOf(plan);
  const press = links.map((link) => {
    const dates = createDates(SEMESTER, today);
    const lead = leadOf(link, profiles[0], profiles, dates, today);
    if (lead.kind !== "found") return null;
    return isOnScreen(link, lead, blocks, view) ? "stays" : lead.date.day;
  });
  expect(press).toEqual(expected.press);
});

it("counts no links to a class that has no date", () => {
  const [profile] = planOf("base");
  const [{ entries }] = profile.timetables;
  const [{ lesson }] = entries;
  if (lesson.when.rhythm === "I") throw new Error("weekly it is");
  lesson.when.column = "other";
  const { columns } = gridOf(profile.timetables, {
    view: "general",
    filter: "all",
  });
  const [link] = classLinksIn(linesOf("@[MA3 Ue 2.1]"));
  expect(columns.other.map(meansAny([link], "general"))).not.toContain(true);
});
