import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import { profileOf, renderApp } from "~/components/groups/testing";
import { PickerPopup } from "~/components/picker/picker-popup";
import { everythingLate } from "~/lib/ohmtools/late";
import type { Popup } from "~/state/open";
import { ProfilePopups } from "./profile-popups";

beforeEach(() => page.viewport(1000, 800));

const dialog = page.getByRole("dialog");
const PROFILES = [profileOf("Plan A"), profileOf("Plan B")];

const POPUPS: Popup[] = [
  { kind: "renameProfile", about: { profile: "Plan A", isChange: true } },
  { kind: "duplicateProfile", about: { profile: "Plan A" } },
  { kind: "picker" },
];
for (const popup of POPUPS)
  it(`${popup.kind}: the new name is not called taken while the dialog moves out`, async () => {
    const app = renderApp(PROFILES, () => (
      <>
        <ProfilePopups />
        <PickerPopup />
      </>
    ));
    await everythingLate();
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
