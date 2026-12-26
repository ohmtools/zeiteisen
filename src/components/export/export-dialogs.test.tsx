import { flush } from "solid-js";
import { beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import "./export-dialogs";
import { ExportPopups } from "./export-popups";

const TIMETABLE = timetable("Meiner", [lesson("MA3")]);
const dialog = page.getByRole("dialog");

beforeEach(() => page.viewport(1000, 800));

const start = () =>
  renderApp({ profiles: [profile("Plan A", [TIMETABLE])] }, ExportPopups);

it("the second press on “Link trotzdem kopieren”, while the dialog moves out, copies nothing more", async () => {
  const copied = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
  start().open.show({
    kind: "sendFiles",
    about: { profile: "Plan A" },
    link: "https://zeiteisen.example.org/s/#v=1&t=abc",
    timetables: [TIMETABLE],
  });
  const copy = dialog.getByRole("button", { name: "Link trotzdem kopieren" });
  await expect.element(copy).toBeVisible();
  const press = copy.element() as HTMLButtonElement;
  press.click();
  flush();
  press.click();
  await expect.element(page.getByText("Link kopiert.").first()).toBeVisible();
  expect(copied).toHaveBeenCalledTimes(1);
});

it("a period that ends before it begins is spoken", async () => {
  start().open.show({ kind: "calendarSpan", about: { profile: "Plan A" } });
  await dialog.getByLabelText("Ende").fill("2020-01-01");
  await expect
    .element(dialog.getByRole("alert"))
    .toHaveTextContent("Das Ende liegt vor dem Beginn.");
});
