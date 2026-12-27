import { flush } from "solid-js";
import { beforeEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import "~/components/late-parts.testing";
import { compose, renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { PickerPopup } from "~/components/picker/picker-popup";
import type { Popup } from "~/state/open";
import "./name-dialogs";
import { ProfilePopups } from "./profile-popups";

beforeEach(() => page.viewport(1000, 800));

const dialog = page.getByRole("dialog");
const PROFILES = [profile("Plan A"), profile("Plan B")];

const POPUPS: Popup[] = [
  { kind: "renameProfile", about: { profile: "Plan A", isChange: true } },
  { kind: "duplicateProfile", about: { profile: "Plan A" } },
  { kind: "picker" },
];
for (const popup of POPUPS)
  it(`${popup.kind}: the new name is not called taken while the dialog moves out`, async () => {
    const app = renderApp({ profiles: PROFILES }, () => (
      <>
        <ProfilePopups />
        <PickerPopup />
      </>
    ));
    app.open.show(popup);
    await dialog.getByLabelText("Name").fill("Neu");
    let isSaid = false;
    const said = new MutationObserver(
      () => (isSaid ||= document.body.innerText.includes("Es gibt schon")),
    );
    said.observe(document.body, { childList: true, subtree: true });
    dialog.element().querySelector("form")!.requestSubmit();
    await expect.element(dialog).not.toBeInTheDocument();
    said.disconnect();
    expect(app.profiles.open().name).toBe("Neu");
    expect(isSaid).toBe(false);
  });

it("why a name is refused is spoken", async () => {
  const app = renderApp({ profiles: PROFILES }, ProfilePopups);
  app.open.show(POPUPS[0]!);
  await dialog.getByLabelText("Name").fill("Plan B");
  await expect
    .element(dialog.getByLabelText("Name"))
    .toHaveAccessibleDescription("Es gibt schon ein Profil mit diesem Namen.");
});

it("why a name is refused is spoken once", async () => {
  const app = renderApp({ profiles: PROFILES }, ProfilePopups);
  app.open.show(POPUPS[0]!);
  await dialog.getByLabelText("Name").fill("Plan B");
  const spoken = () =>
    [...document.querySelectorAll("[aria-live], [role=alert]")].filter(
      ({ textContent }) => textContent.includes("Es gibt schon"),
    );
  await vi.waitFor(() => expect(spoken()).not.toEqual([]));
  // The fields' own voice waits a moment before it speaks
  await new Promise((done) => setTimeout(done, 1000));
  expect(spoken()).toHaveLength(1);
});

const FILLED = [profile("Plan A", [timetable("T", [lesson("MA3")])])];
const MANAGE: Popup = {
  kind: "manageTimetable",
  about: { profile: "Plan A", timetable: "T", isChange: true },
};
for (const popup of [...POPUPS, MANAGE])
  it(`${popup.kind}: Enter that ends an input method's composition does not submit it`, async () => {
    const app = renderApp({ profiles: FILLED }, () => (
      <>
        <ProfilePopups />
        <PickerPopup />
      </>
    ));
    const before = app.profiles.all();
    app.open.show(popup);
    await dialog.getByLabelText("Name").fill("Neu");
    await compose();
    flush();
    expect(app.open.popup()).toBe(popup);
    expect(app.profiles.all()).toBe(before);
    await userEvent.keyboard("{Enter}");
    await expect.element(dialog).not.toBeInTheDocument();
    expect(app.profiles.all()).not.toBe(before);
  });

it("the name proposed for the copy of a profile with an old name can be used", async () => {
  const app = renderApp({ profiles: [profile("EI/3")] }, ProfilePopups);
  app.open.show({ kind: "duplicateProfile", about: { profile: "EI/3" } });
  await expect.element(dialog.getByLabelText("Name")).not.toHaveValue("");
  await expect
    .element(dialog.getByRole("button", { name: "Duplizieren" }))
    .toBeEnabled();
});
