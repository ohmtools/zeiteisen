import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import { GroupsPanel } from "./groups-panel";
import { classIn, profileOf, renderApp, timetableOf } from "./testing";

beforeEach(() => page.viewport(1440, 900));

it("a category of 99 groups has 99 cells, all as wide", async () => {
  const lessons = [classIn({ category: 99, index: 7 })];
  const app = renderApp(
    [profileOf("Plan A", [timetableOf("A", lessons)])],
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
