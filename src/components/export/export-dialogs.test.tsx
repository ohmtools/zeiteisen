import { flush } from "solid-js";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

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
    .element(dialog.getByLabelText("Ende"))
    .toHaveAccessibleDescription("Das Ende liegt vor dem Beginn.");
});

it("with text at 125 % on a phone both days of the period can be read with their years", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "20px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start().open.show({ kind: "calendarSpan", about: { profile: "Plan A" } });
  for (const name of ["Beginn", "Ende"]) {
    const field = dialog.getByLabelText(name);
    await expect.element(field).toBeVisible();
    const input = field.element() as HTMLInputElement;
    const { offsetWidth } = input;
    // As wide as what it shows
    input.style.cssText = "width: max-content; min-width: 0";
    expect(offsetWidth, name).toBeGreaterThanOrEqual(input.offsetWidth);
  }
});

it("with text at 200 % on a phone the timetables to send along are there to save", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start().open.show({
    kind: "sendFiles",
    about: { profile: "Plan A" },
    link: "https://zeiteisen.example.org/s/#v=1&t=abc",
    timetables: [TIMETABLE, timetable("Zweiter", [lesson("PHY")])],
  });
  const list = dialog.getByRole("list");
  await expect.element(list).toBeInTheDocument();
  const row = list.getByRole("listitem").first().element();
  expect(list.element().clientHeight).toBeGreaterThanOrEqual(row.clientHeight);
});

it("a day of the period that is half typed keeps what stands there", async () => {
  start().open.show({ kind: "calendarSpan", about: { profile: "Plan A" } });
  const begin = dialog.getByLabelText("Beginn");
  await begin.fill("2026-10-21");
  await begin.click({ position: { x: 14, y: 18 } });
  await userEvent.keyboard("{Backspace}");
  await expect.element(begin).toHaveValue("");
  await userEvent.keyboard("03");
  await expect.element(begin).toHaveValue("2026-03-21");
});
