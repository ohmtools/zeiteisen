import { beforeEach, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { GroupsPanel } from "./groups-panel";
import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";

beforeEach(() => page.viewport(1440, 900));

it("a category of 99 groups has 99 cells, all as wide", async () => {
  const lessons = [lesson("MA3", { group: "99.7" })];
  const app = renderApp(
    { profiles: [profile("Plan A", [timetable("A", lessons)])] },
    () => <GroupsPanel />,
  );
  app.open.panels.show("groups");
  await expect
    .element(page.getByRole("button", { name: "99.7", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  const cells = page.getByRole("button", { name: /^99\.\d+$/ }).elements();
  expect(cells).toHaveLength(99);
  const widths = cells.map((cell) => cell.getBoundingClientRect().width);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.1);
});

it("a dashed line is around a group that is partly on, and around no other", async () => {
  const lessons = ["3.1", "3.1", "3.2"].map((group) =>
    lesson("MA3", { group }),
  );
  const plan = profile("Plan A", [timetable("A", lessons)]);
  plan.timetables[0].entries[0].isOn = false;
  const app = renderApp({ profiles: [plan] }, () => <GroupsPanel />);
  app.open.panels.show("groups");
  const cell = (name: string) =>
    page.getByRole("button", { name, exact: true }).element();
  await expect.poll(() => cell("3.1")).toBeVisible();
  const [none, line] = ["rgba(0, 0, 0, 0)", expect.not.stringMatching(/ 0\)$/)];
  for (const [name, style, color] of [
    ["3.1", "dashed", line],
    ["3.2", "solid", none],
    ["3.3", "solid", none],
  ] as const) {
    const { borderTopStyle, borderTopColor } = getComputedStyle(cell(name));
    expect([borderTopStyle, borderTopColor]).toEqual([style, color]);
  }
});

it("a group is as high as its line of text with large letters, too", async () => {
  const root = document.documentElement;
  root.style.fontSize = "32px";
  onTestFinished(() => void root.style.removeProperty("font-size"));
  const app = renderApp(
    {
      profiles: [
        profile("Plan A", [timetable("A", [lesson("MA3", { group: "3.1" })])]),
      ],
    },
    () => <GroupsPanel />,
  );
  app.open.panels.show("groups");
  const cell = page.getByRole("button", { name: "3.1", exact: true });
  await expect.element(cell).toBeVisible();
  const { lineHeight } = getComputedStyle(cell.element());
  expect(cell.element().clientHeight).toBeGreaterThanOrEqual(
    parseFloat(lineHeight),
  );
});
