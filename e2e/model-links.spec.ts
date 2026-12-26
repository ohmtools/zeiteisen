import { expect, test, WITHOUT_MOTION } from "./app";
import { hashOf, profile, SUBJECTS } from "./data";
import { importDialog } from "./data-tools";
import { storedProfiles } from "./groups";

test.use({
  ...WITHOUT_MOTION,
  catalog: { "timetables/EI/BEI3.timetable": SUBJECTS },
});

// Mail programs and messengers take what stands around a link into it, and the browser writes it
// into the address in its own way.
for (const [what, end] of [
  ["nothing", ""],
  ["a German quote", "“"],
  ['a " and a >', '">Plan</a>'],
  ["a full stop and a bracket", ".)"],
  ["a space and a word", " Bis morgen!"],
  ["an emoji", "👍"],
])
  test(`a link brings the classes that were on, with ${what} behind it`, async ({
    app,
    context,
    page,
  }) => {
    // 7 classes in the order of their texts: 1101100
    const link = `/s/#v=1&t=${hashOf(SUBJECTS)}.2A${end}`;
    await context.route("**/mail", (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: `<a href="${link.replaceAll('"', "&quot;")}">Mein Plan</a>`,
      }),
    );
    await app.open({ profiles: [profile("Plan A")] }, "/mail");
    await page.getByRole("link", { name: "Mein Plan" }).click();
    await app.press(app.button("Importieren", importDialog(app)));
    await expect(importDialog(app)).toHaveCount(0);
    await expect
      .poll(async () =>
        (await storedProfiles(app))[1]?.timetables.map(({ subjects }) =>
          subjects.extra.map(({ enabled }) => enabled),
        ),
      )
      .toEqual([[true, true, false, true, true, false, false]]);
  });
