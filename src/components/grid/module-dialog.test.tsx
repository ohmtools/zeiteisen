import { expect, it } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { DEGREES } from "~/lib/storage";
import { byAnotherTab, settled } from "~/state/catalog.testing";
import { GridPopups } from "./grid-popups";

const same = (text: string) => ({ de: text, en: text });
const PROGRAMS: DegreeProgram[] = [
  {
    name: "B-EI",
    modules: [
      {
        name: same("Mathematik 3"),
        code: "MA3",
        sws: { lecture: 2.5, exercise: 2, laboratory: 0 },
        lp: 5,
        description: same("Reihen"),
        test: same("Klausur"),
      },
    ],
  },
];

it("once its module was gone it does not open again by itself", async () => {
  const plan = profile("Plan A", [
    timetable("BEI3", [lesson("MA3", { degreeProgram: "B-EI" })]),
  ]);
  const app = renderApp(
    {
      profiles: [plan],
      texts: { [DEGREES.key]: DEGREES.write(PROGRAMS) },
    },
    GridPopups,
  );
  app.open.show({
    kind: "module",
    about: {
      profile: "Plan A",
      timetable: "BEI3",
      entry: { place: 0, lesson: plan.timetables[0].entries[0].lesson },
      isChange: false,
    },
  });
  const dialog = page.getByRole("dialog", { name: "Mathematik 3" });
  await expect.element(dialog.getByText("Vorlesung: 2,5")).toBeVisible();
  byAnotherTab(DEGREES, [])();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  byAnotherTab(DEGREES, PROGRAMS)();
  await settled();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
});
