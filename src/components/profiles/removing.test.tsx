import { flush } from "solid-js";
import { beforeEach, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { toast } from "~/lib/ohmtools/toasts";
import { closeTabs, refuse } from "~/state/catalog.testing";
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

it.fails.for<
  [string, string, (removing: ReturnType<typeof useRemoving>) => void]
>([
  [
    "profile",
    "Profil „Plan C“ gelöscht.",
    (removing) => removing.removeProfile("Plan C"),
  ],
  [
    "timetable",
    "„C“ entfernt.",
    (removing) => removing.removeTimetable("Plan C", "C"),
  ],
])(
  "a %s whose removal the browser refuses to store is not told as removed",
  async ([, done, remove]) => {
    // What the case before said
    toast.dismiss();
    renderApp(
      { profiles: [profile("Plan C", [timetable("C", [])]), PLAN_B] },
      () => <Remove remove={remove} />,
    );
    onTestFinished(closeTabs);
    refuse();
    await page.getByRole("button", { name: "Entfernen" }).click();
    await expect
      .element(
        page.getByText("Nur in diesem Tab geändert, nicht gespeichert."),
        { timeout: 3000 },
      )
      .toBeVisible();
    await expect.element(page.getByText(done)).not.toBeInTheDocument();
  },
);
