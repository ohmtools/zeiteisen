import { flush } from "solid-js";
import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { useRemoving } from "./removing";

beforeEach(() => page.viewport(1000, 800));

const PLAN_B = profile("Plan B", [timetable("B", [lesson("MA3")])]);

const undo = () =>
  page.getByRole("button", { name: "Rückgängig" }).element() as HTMLElement;

function Remove(props: {
  remove: (removing: ReturnType<typeof useRemoving>) => void;
}) {
  const removing = useRemoving();
  return (
    <button type="button" onClick={() => props.remove(removing)}>
      Entfernen
    </button>
  );
}

it("a timetable comes back once, however often “Rückgängig” is pressed", async () => {
  const app = renderApp(
    {
      profiles: [
        profile("Plan A", [
          timetable("A", [lesson("MA3")]),
          timetable("B", [lesson("MA3")]),
        ]),
      ],
    },
    () => (
      <Remove remove={(removing) => removing.removeTimetable("Plan A", "A")} />
    ),
  );
  const names = () => app.profiles.open().timetables.map(({ name }) => name);
  await page.getByRole("button", { name: "Entfernen" }).click();
  await expect.element(page.getByText("„A“ entfernt.")).toBeVisible();
  expect(names()).toEqual(["B"]);
  const button = undo();
  button.click();
  button.click();
  flush();
  expect(names()).toEqual(["A", "B"]);
  await expect
    .element(page.getByText(/Lässt sich nicht mehr/))
    .not.toBeInTheDocument();
});

it("a profile whose name is taken by now does not come back, and it says so", async () => {
  const app = renderApp({ profiles: [profile("Plan A"), PLAN_B] }, () => (
    <Remove remove={(removing) => removing.removeProfile("Plan A")} />
  ));
  await page.getByRole("button", { name: "Entfernen" }).click();
  await expect
    .element(page.getByText("Profil „Plan A“ gelöscht."))
    .toBeVisible();
  app.profiles.apply((now) => ({
    ...now,
    profiles: [...now.profiles, profile("plan a")],
  }));
  undo().click();
  await expect.element(page.getByText(/Lässt sich nicht mehr/)).toBeVisible();
  expect(app.profiles.all().map(({ name }) => name)).toEqual([
    "Plan B",
    "plan a",
  ]);
});
