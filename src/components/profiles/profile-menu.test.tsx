import { expect, it } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { profile } from "~/lib/model/testing";
import { ProfileMenu } from "./profile-menu";

it("the heading of the exports says what they do, however long the profile's name is", async () => {
  await page.viewport(1000, 800);
  const name = "Drittes Semester mit allen Wahlpflichtfächern und Praktika";
  const app = renderApp({ profiles: [profile(name)] }, () => (
    <>
      <button type="button">Profil</button>
      <ProfileMenu />
    </>
  ));
  const anchor = page.getByRole("button", { name: "Profil", exact: true });
  app.open.show({
    kind: "profiles",
    anchor: anchor.element() as HTMLElement,
  });
  const heading = page.getByRole("heading", { name: `${name} exportieren` });
  await expect.element(heading).toBeVisible();
  const text = document.createTreeWalker(heading.element(), 4).nextNode()!;
  const end = document.createRange();
  end.setStart(text, text.textContent!.lastIndexOf("exportieren"));
  end.setEnd(text, text.textContent!.length);
  expect(end.getBoundingClientRect().right).toBeLessThanOrEqual(
    heading.element().getBoundingClientRect().right,
  );
});
