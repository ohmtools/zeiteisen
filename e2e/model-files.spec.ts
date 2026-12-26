import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { profile, subject, SUBJECTS, timetable, type Subject } from "./data";
import { openProfileMenu } from "./data-tools";
import { storedProfiles } from "./groups";

test.use(WITHOUT_MOTION);

const PLAIN = SUBJECTS.slice(0, 2);
const picker = (app: App) =>
  app.page.getByRole("dialog", { name: "Stundenpläne hinzufügen" });

// What a browser does to the name of a download differs: Firefox makes % a _, WebKit ~.
for (const [name, saved] of [
  ["Übung für ß & é", "Übung für ß & é"],
  ["v2.3 = 1+1; #neu (für 'alle', @x)", "v2.3 = 1+1; #neu (für 'alle', @x)"],
  // Names that no version lets one type any more
  ["Mo/Di: was?", "Mo-Di- was-"],
  ["con", "con_"],
])
  test(`"${name}" is saved as "${saved}", unchanged`, async ({ app }) => {
    await app.open({ profiles: [profile(name, [timetable(name, PLAIN)])] });
    await openProfileMenu(app, name);
    const out = await app.download(app.button(".profile"));
    expect(out.name).toBe(`${saved}.profile`);
    const [plan] = await storedProfiles(app);
    expect(out.text).toBe(
      JSON.stringify(
        plan.timetables.map(({ name, origin, subjects }) => ({
          name,
          origin,
          subjects,
        })),
        null,
        2,
      ),
    );
  });

test("a timetable goes out as a file and is the same on another device", async ({
  app,
}) => {
  const all: Subject[] = [
    ...SUBJECTS,
    subject("Ü'b „ß“ 👩‍🔬", {
      note: 'Zeile 1\nZeile 2\t\\ "',
      kind: ["SU", "SU"],
    }),
  ];
  await app.open({
    profiles: [profile("Plan A", [timetable("Übung", all, { off: [0] })])],
  });
  await app.openPanel("Gruppen");
  const file = await app.download(app.button("Übung herunterladen"));
  expect(file).toEqual({
    name: "Übung.timetable",
    text: JSON.stringify(
      (await storedProfiles(app))[0].timetables[0].subjects.subjects,
      null,
      2,
    ),
  });

  // An open app would answer to its storage being emptied.
  await app.page.goto("about:blank");
  await app.open({ profiles: [profile("Plan B"), profile("Plan C")] });
  await app.openPanel("Gruppen");
  await app.press(app.button("Stundenpläne hinzufügen").first());
  await app.upload(app.button("Datei hochladen…", picker(app)), file);
  await app.press(app.button("Hinzufügen", picker(app)));
  await expect
    .poll(async () => (await storedProfiles(app))[0].timetables)
    .toEqual([timetable("Übung", all)]);
});
