import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import {
  classIn,
  profileOf,
  renderApp,
  timetableOf,
} from "~/components/groups/testing";
import "./export-dialogs";
import { ExportPopups } from "./export-popups";

const TIMETABLE = timetableOf("Meiner", [classIn()]);
const dialog = page.getByRole("dialog");

beforeEach(() => page.viewport(1000, 800));

const start = () => renderApp([profileOf("Plan A", [TIMETABLE])], ExportPopups);

it("a period that ends before it begins is spoken", async () => {
  start().open.show({ kind: "calendarSpan", about: { profile: "Plan A" } });
  await dialog.getByLabelText("Ende").fill("2020-01-01");
  await expect
    .element(dialog.getByRole("alert"))
    .toHaveTextContent("Das Ende liegt vor dem Beginn.");
});
