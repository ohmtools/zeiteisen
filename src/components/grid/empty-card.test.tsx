import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { open } from "./testing";

onWednesday();

const button = (name: string) => page.getByRole("button", { name });

it("the picker opens for the profile that is empty, not for a new one", async () => {
  const app = await open(null);
  await button("Stundenplan hinzufügen").click();
  expect(app.open.popup()).toMatchObject({
    kind: "picker",
    about: { profile: "Plan A", isChange: true },
  });
});
