import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";

import { expect, WITHOUT_MOTION, type App } from "./app";
import { Editor } from "./classes";
import { profile, subject, SUBJECTS, timetable, weekly } from "./data";
import { CLASS, later, LIMIT, Notes, plan, test } from "./notes";
import { NO_ANSWER } from "./start";

test.use(WITHOUT_MOTION);

/** A line through a text is drawn by the text or by anything around it. */
const isStruck = (text: Locator) =>
  text.evaluate((element) => {
    for (let one: Element | null = element; one; one = one.parentElement)
      if (getComputedStyle(one).textDecorationLine === "line-through")
        return true;
    return false;
  });

const alike = (length: number) => "a".repeat(length);

test("without notes there is a field that says what to do, and nothing to download", async ({
  app,
  notes,
  page,
}) => {
  await notes.open();
  await expect(notes.text).toHaveValue("");
  await expect(notes.text).toHaveAttribute(
    "placeholder",
    "Notizen hier eingeben…",
  );
  await expect(notes.text).toHaveAttribute("aria-keyshortcuts", /^n( |$)/);
  await expect(
    page.getByText(
      "Nur auf diesem Gerät, nie in einem Link oder einer Profildatei.",
    ),
  ).toBeVisible();
  await expect(notes.bar.getByRole("button")).toHaveText([
    "Aufgabe",
    "Überschrift",
    "Link",
    "Termin",
  ]);
  await expect(
    app.button("Notizen als Textdatei herunterladen"),
  ).toBeDisabled();
  await expect(
    app.button("Notizen aus einer Textdatei hochladen"),
  ).toBeEnabled();
});

test.describe("in English", () => {
  test.use({ locale: "en-US" });

  test("the panel speaks English", async ({ app, page }) => {
    await app.open({
      profiles: [plan()],
      notes: "- [ ] Sheet @[2026-10-26 08:00 XYZ SU]",
    });
    const text = page.getByRole("textbox", { name: "Notes" });
    await expect(
      text.getByRole("checkbox", { name: "Task: Sheet XYZ SU" }),
    ).toBeVisible();
    await text.getByRole("button", { name: "XYZ SU Mon 10/26" }).click();
    await expect(
      page.getByRole("dialog", { name: "Class not found" }),
    ).toContainText(
      "On Mon 10/26 this class no longer exists: changed or removed.",
    );
  });
});

test("reading shows headings, tasks, links and everything else as it was written", async ({
  notes,
}) => {
  await notes.open(
    [
      "# Klausuren",
      "- [ ] Blatt 3, siehe www.example.org.",
      "  * [x] Blatt  2 [Plan](https://example.org/a_(b))",
      "#kein Titel",
      "",
      "- [] keine Aufgabe @[die Folien] [x](javascript:alert(1))",
      "Ümläute 📎  zwei  Leerzeichen",
    ].join("\n"),
  );
  await expect(notes.text.getByRole("checkbox")).toHaveCount(2);
  await expect(notes.task("Blatt 3, siehe www.example.org.")).not.toBeChecked();
  await expect(notes.task("Blatt 2 Plan")).toBeChecked();
  const links = notes.text.getByRole("link");
  await expect(links).toHaveText(["www.example.org", "Plan"]);
  await expect(links.first()).toHaveAttribute(
    "href",
    "https://www.example.org/",
  );
  await expect(links.last()).toHaveAttribute(
    "href",
    "https://example.org/a_(b)",
  );
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  const heading = notes.text.getByText("Klausuren", { exact: true });
  await expect(heading).toHaveCSS("font-weight", "600");
  await expect(notes.text.getByText("#kein Titel")).toHaveCSS(
    "font-weight",
    "400",
  );
  await expect(notes.text).toContainText(
    "- [] keine Aufgabe @[die Folien] [x](javascript:alert(1))",
  );
  await expect(notes.text).toContainText("Ümläute 📎  zwei  Leerzeichen");
  expect(await isStruck(notes.text.getByText("Blatt  2 "))).toBe(true);
  expect(await isStruck(notes.text.getByText("Blatt 3, siehe "))).toBe(false);
});

test("reading changes nothing in the storage, a task only its own box", async ({
  notes,
}) => {
  const text = "- [ ] a\n\t* [X] b  \n- [ ] c\n";
  await notes.open(text);
  await notes.expectStored(text);
  await notes.task("b").click();
  await expect(notes.task("b")).not.toBeChecked();
  await notes.expectStored("- [ ] a\n\t* [ ] b  \n- [ ] c\n");
  await notes.task("c").click();
  await expect(notes.task("c")).toBeChecked();
  await notes.expectStored("- [ ] a\n\t* [ ] b  \n- [x] c\n");
  await notes.isRead();
});

test("notes in the storage that are no text count as none", async ({
  notes,
}) => {
  await notes.open("", { raw: { "tt.notes.v1": "{broken" } });
  await expect(notes.text).toHaveValue("");
});

test("long runs of brackets are read at once", async ({ notes }) => {
  const runs = ["[", "@[", "[x](https://a.de/(", "(www.a.de", "@[a "];
  await notes.open(
    `Anfang\n${runs.map((one) => one.repeat(30_000)).join("\n")}\nEnde`,
  );
  await expect(notes.text.getByText("Anfang", { exact: true })).toBeVisible();
  await expect(notes.text.getByText("Ende", { exact: true })).toBeAttached();
});

test("near the limit the length is shown, at the limit nothing goes in any more", async ({
  app,
  notes,
  page,
}) => {
  await notes.open(alike(LIMIT * 0.9 - 1));
  await expect(page.getByText(/ \/ 1\.000\.000 Zeichen$/)).toHaveCount(0);
  await notes.goToEnd();
  await notes.text.pressSequentially("b");
  await expect(
    page.getByText("900.000 / 1.000.000 Zeichen", { exact: true }),
  ).toBeVisible();

  await notes.open(alike(LIMIT - 2));
  await notes.goToEnd();
  await notes.text.pressSequentially("bcd");
  const full = "Grenze erreicht: 1.000.000 Zeichen.";
  await expect(page.getByText(full, { exact: true })).toBeVisible();
  await notes.expectStored(`${alike(LIMIT - 2)}bc`);
  await notes.insert("Aufgabe");
  await expect(app.toasts.getByText(full)).toBeVisible();
  await notes.expectStored(`${alike(LIMIT - 2)}bc`);
});

test("a storage that refuses is reported once, until it takes the notes again", async ({
  app,
  notes,
  page,
}) => {
  await notes.open("alt");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "tt.notes.v1" && !value.includes("ok"))
        throw new DOMException("full", "QuotaExceededError");
      set.call(this, key, value);
    };
  });
  await notes.write(" neu");
  const refused = app.toasts.getByText(
    "Dein Browser hat das Speichern abgelehnt; die Änderung ist nach dem Neuladen weg.",
  );
  await expect(refused).toHaveCount(1);
  await expect(notes.text).toHaveValue("alt neu");
  await notes.expectStored("alt");
  await notes.text.pressSequentially(" ok");
  await notes.expectStored("alt neu ok");
});

test.describe("files", () => {
  const upload = "Notizen aus einer Textdatei hochladen";

  test("the way in stands before the way out", async ({ app, notes }) => {
    await notes.open("eins");
    const places = await Promise.all(
      [upload, "Notizen als Textdatei herunterladen"].map(async (name) => {
        const box = await app.button(name).boundingBox();
        return box!.x;
      }),
    );
    expect(places[0]).toBeLessThan(places[1]);
  });

  test("a download holds the text as it is and says the day", async ({
    app,
    notes,
  }) => {
    const text = "# Größe 📎\n- [ ] a\n";
    await notes.open(text);
    expect(
      await app.download(app.button("Notizen als Textdatei herunterladen")),
    ).toEqual({
      name: "zeiteisen-notizen-2026-10-21.txt",
      text,
    });
  });

  test("an upload takes the place of the notes and can be undone", async ({
    app,
    notes,
  }) => {
    await notes.open("alt");
    await app.upload(app.button(upload), {
      name: "neu.txt",
      text: "\ufeffeins\r\nzwei\r",
    });
    await notes.expectStored("eins\nzwei\n");
    await expect(
      app.toasts.getByText("Notizen durch neu.txt ersetzt."),
    ).toBeVisible();
    await app.button("Rückgängig", app.toasts).click();
    await notes.expectStored("alt");
  });

  const uploaded = async (app: App, notes: Notes) => {
    await notes.open("alt");
    // On a phone the button lies where the notes were opened: at once, it would be a double press.
    await notes.write();
    await app.upload(app.button(upload), { name: "neu.txt", text: "neu" });
    const toast = app.toasts.getByRole("listitem");
    await expect(toast).toContainText("Notizen durch neu.txt ersetzt.");
    return async () => {
      const { y, height } = (await toast.boundingBox())!;
      return y + height;
    };
  };

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test.fail(
      "what is said about an upload stands above the insert bar, not over it",
      async ({ app, notes }) => {
        const bottom = await uploaded(app, notes);
        const bar = (await notes.bar.boundingBox())!;
        await expect.poll(bottom, { timeout: 2000 }).toBeLessThanOrEqual(bar.y);
      },
    );
  });

  test("on a wide screen, where the bar is not at the lower edge, it stands at that edge", async ({
    app,
    notes,
    page,
  }) => {
    const bottom = await uploaded(app, notes);
    const { height } = page.viewportSize()!;
    await expect.poll(bottom, { timeout: 2000 }).toBeGreaterThan(height - 40);
  });

  test("undoing an upload never overwrites what was written since", async ({
    app,
    notes,
  }) => {
    await notes.open("alt");
    await app.upload(app.button(upload), { name: "neu.txt", text: "neu" });
    await notes.goToEnd();
    await notes.text.pressSequentially("!");
    await app.button("Rückgängig", app.toasts).click();
    await expect(
      app.toasts.getByText(
        "Lässt sich nicht mehr rückgängig machen: Inzwischen wurde etwas geändert.",
      ),
    ).toBeVisible();
    await notes.expectStored("neu!");
  });

  test("an upload into empty notes, or of the same text, needs no undo", async ({
    app,
    notes,
  }) => {
    await notes.open();
    const file = { name: "neu.txt", text: "neu" };
    await app.upload(app.button(upload), file);
    await notes.expectStored("neu");
    await app.upload(app.button(upload), file);
    await notes.expectStored("neu");
    await expect(app.button("Rückgängig", app.toasts)).toHaveCount(0);
  });

  test("what is no text, or too long, is refused with its reason", async ({
    app,
    notes,
  }) => {
    await notes.open("alt");
    await app.upload(app.button(upload), { name: "a.txt", text: "a\0b" });
    await expect(
      app.toasts.getByText("a.txt: Keine Textdatei (UTF-8)."),
    ).toBeVisible();
    await app.upload(app.button(upload), {
      name: "b.txt",
      text: alike(LIMIT + 1),
    });
    await expect(
      app.toasts.getByText("b.txt: Länger als 1.000.000 Zeichen."),
    ).toBeVisible();
    await notes.expectStored("alt");
  });
});

test.describe("links to a class", () => {
  test("say class and dates; past ones are struck through", async ({
    notes,
  }) => {
    await notes.open(
      `@[2026-10-20 10:00 MA3 Ue 2.1] ${CLASS} @[MA3 Ue 2.1] @[ma3] ` +
        "@[2026-10-27 2026-11-10 MA3 Ue 2.1] @[2026-10-27+ 2026-11-10- 10:00 MA3]",
    );
    const chips = notes.text.getByRole("button");
    const names = [
      "MA3 Ue Di 20.10.",
      "MA3 Ue Di 27.10.",
      "MA3 Ue 2.1 jeder Termin",
      "ma3 jeder Termin",
      "MA3 Ue 2.1 jeder Termin 27.10., 10.11.",
      "ma3".toUpperCase() + " jeder Termin Di 27.10.–Di 10.11. 10:00",
    ];
    await expect(chips).toHaveCount(names.length);
    for (const [i, name] of names.entries())
      await expect(chips.nth(i)).toHaveAccessibleName(name);
    const line = (i: number) => chips.nth(i).getByText(/^MA3$/i);
    await expect(line(0)).toHaveCSS("text-decoration-line", "line-through");
    await expect(line(1)).toHaveCSS("text-decoration-line", "none");
    await expect(chips.nth(1)).toHaveAccessibleDescription(
      "Im Stundenplan zeigen",
    );
    await expect(chips.nth(2)).toHaveAccessibleDescription(
      "Nächsten Termin im Stundenplan zeigen",
    );
  });

  test("have the colour of the class's kind", async ({ app, notes }) => {
    await notes.open(CLASS);
    const colour = await app
      .block("MA3 Ue · 2.1")
      .evaluate((block) => getComputedStyle(block).backgroundColor);
    await expect(notes.chip("MA3 Ue Di 27.10.")).toHaveCSS(
      "background-color",
      colour,
    );
  });

  test("go to the week and the view of the class", async ({ app, notes }) => {
    await notes.open(`${CLASS} und @[PHY SU]`);
    await app.tab("Allgemein").click();
    await notes.chip("PHY SU jeder Termin").click();
    await expect(app.tab("Allgemein")).toHaveAttribute("aria-selected", "true");
    await notes.chip("MA3 Ue Di 27.10.").click();
    await expect(app.tab("Woche")).toHaveAttribute("aria-selected", "true");
    await expect(app.button(/KW 44/)).toBeVisible();
    await notes.chip("PHY SU jeder Termin").click();
    await expect(app.button(/KW 43/)).toBeVisible();
    await notes.isRead();
  });

  test.describe("in a low window", () => {
    test.use({ viewport: { width: 1180, height: 390 } });

    for (const [behavior, reducedMotion] of [
      ["instant", "reduce"],
      ["smooth", "no-preference"],
    ] as const)
      test.describe(`motion: ${reducedMotion}`, () => {
        test.use({ contextOptions: { reducedMotion } });

        test(`scroll to the class: ${behavior}`, async ({
          app,
          notes,
          page,
        }) => {
          await notes.open("@[2026-10-20 14:00 MA3 Ue 2.2]");
          const scrolls = await page.evaluateHandle(() => {
            const scrolls: unknown[] = [];
            const scroll = Element.prototype.scrollIntoView;
            Element.prototype.scrollIntoView = function (how) {
              if (this.closest("main") && typeof how === "object")
                scrolls.push(how.behavior);
              scroll.call(this, how);
            };
            return scrolls;
          });
          await notes.chip("MA3 Ue Di 20.10.").click();
          await expect(app.block("MA3 Ue · 2.2")).toBeInViewport({ ratio: 1 });
          expect(await scrolls.jsonValue()).toEqual([behavior]);
        });
      });
  });

  test("that lead nowhere can be read as well as any text", async ({
    notes,
    page,
  }) => {
    await notes.open("@[2026-10-27 10:00 XYZ Ue 2.1]");
    await expect(notes.chip(/^XYZ/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withRules("color-contrast")
      .analyze();
    expect(
      violations.flatMap(({ nodes }) => nodes.map((one) => one.failureSummary)),
    ).toEqual([]);
  });

  test("to a class that is switched off lead to its group", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open(CLASS, { profiles: [plan(SUBJECTS, [1])] });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").click();
    const popup = page.getByRole("dialog", { name: "Termin ausgeschaltet" });
    await expect(popup).toContainText(
      "„MA3 Ue 2.1“ ist in diesem Profil ausgeschaltet.",
    );
    await expect(popup.getByRole("button")).toHaveText([
      "In der Gruppenwahl zeigen",
      "Als Text behalten",
    ]);
    await app.button("In der Gruppenwahl zeigen", popup).click();
    await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
    await notes.expectStored(CLASS);
  });

  test("to a class that is switched off lead the keyboard into the groups, not to the edge that sets their width", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open(CLASS, { profiles: [plan(SUBJECTS, [1])] });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").press("Enter");
    const show = app.button("In der Gruppenwahl zeigen");
    await expect(show).toBeFocused();
    await show.press("Enter");
    const panel = page.getByRole("region", { name: "Gruppen" });
    await expect(panel).toBeVisible();
    await expect(panel.locator(":focus")).toHaveCount(1);
    await expect(panel.getByRole("separator")).not.toBeFocused();
  });

  test("to a class of another profile lead there", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open(CLASS, {
      profiles: [profile("Leer"), plan(SUBJECTS, [], "Plan „B“")],
    });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").click();
    const popup = page.getByRole("dialog", { name: "Nicht in diesem Profil" });
    await expect(popup).toContainText(
      "„MA3 Ue 2.1“ steht im Profil „Plan „B““.",
    );
    await app.button("Zu „Plan „B““ wechseln", popup).click();
    await expect(notes.chip("MA3 Ue Di 27.10.")).toBeVisible();
  });

  test("that lead nowhere can be linked again", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open(`Blatt ${CLASS}!`, { profiles: [plan(later())] });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").click();
    const popup = page.getByRole("dialog", { name: "Termin nicht gefunden" });
    await expect(popup).toContainText(
      "Am Di 27.10. ist „MA3 Ue 2.1“ um 10:15 statt 10:00.",
    );
    await expect(popup.getByRole("button")).toHaveText([
      "Neu verknüpfenUe 2.1 10:15",
      "Neu verknüpfenUe 2.2 14:00",
      "Als Text behalten",
    ]);
    await app.button(/10:15$/, popup).click();
    await notes.expectStored("Blatt @[2026-10-27 10:15 MA3 Ue 2.1]!");
    await expect(notes.chip("MA3 Ue Di 27.10.")).toBeFocused();
  });

  // user, 2026-12-26
  test("that lead nowhere can become text, which keeps their date", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open("Blatt @[2026-10-27 10:00 XYZ Ue 2.1]!");
    await notes.chip("XYZ Ue 2.1 Di 27.10.").click();
    await app.button("Als Text behalten", page.getByRole("dialog")).click();
    await notes.expectStored("Blatt XYZ Ue 2.1, Di 27.10. 10:00!");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(app.page.locator(":focus")).toHaveCount(1);
  });

  test("tell a class without fitting dates from one that is gone", async ({
    notes,
    page,
  }) => {
    await notes.open("@[2026-10-28 MA3 Ue 2.1] @[MA4]");
    await notes.chip("MA3 Ue 2.1 jeder Termin Mi 28.10.").click();
    await expect(
      page.getByRole("dialog", { name: "Kein passender Termin" }),
    ).toContainText(
      "„MA3 Ue 2.1“ gibt es noch, aber keinen Termin, der zu diesem Link passt.",
    );
    await page.keyboard.press("Escape");
    await notes.chip("MA4 jeder Termin").click();
    await expect(
      page.getByRole("dialog", { name: "Fach nicht gefunden" }),
    ).toContainText(
      "„MA4“ steht in keinem Profil mehr: geändert oder gelöscht.",
    );
  });

  test("that lead nowhere say so before they are pressed", async ({
    notes,
  }) => {
    await notes.open("@[MA4]");
    await expect(notes.chip("MA4 jeder Termin")).toHaveAccessibleDescription(
      "Fach nicht gefunden",
    );
  });
});

test.describe("links follow their class", () => {
  const openEditor = async ({ app }: Notes) => {
    await app.block("MA3 Ue · 2.1").click();
    await app.button("Termin bearbeiten").click();
    return new Editor(app);
  };
  const edit = async (notes: Notes) => {
    const editor = await openEditor(notes);
    await editor.field("Beginn").fill("10:15");
    await editor.field("Ende").fill("11:45");
    await editor.press("Speichern");
    await editor.expectClosed();
  };
  const moved = "@[2026-10-27 10:15 MA3 Ue 2.1]";

  test("through an edit, with an undo of their own", async ({ app, notes }) => {
    await notes.open(`${CLASS} @[2026-10-27 10:00 PHY SU]`);
    await edit(notes);
    await expect(
      app.toasts.getByText("1 Link in den Notizen angepasst."),
    ).toBeVisible();
    await notes.expectStored(`${moved} @[2026-10-27 10:00 PHY SU]`);
    await app.button("Rückgängig", app.toasts).click();
    await notes.expectStored(`${CLASS} @[2026-10-27 10:00 PHY SU]`);
    await expect(app.block("MA3 Ue · 2.1")).toContainText("10:15");
  });

  test("and those that cannot are counted in the same message", async ({
    app,
    notes,
  }) => {
    // user, 2026-12-26: a link to several days follows, but only if the class is held on all of them.
    await notes.open(
      `${CLASS} @[2026-10-27 2026-10-28 10:00 MA3 Ue 2.1]\n${CLASS}`,
    );
    await edit(notes);
    await expect(
      app.toasts.getByText("2 Links in den Notizen angepasst."),
    ).toBeVisible();
    await expect(
      app.toasts.getByText("1 Link in den Notizen zeigt jetzt ins Leere."),
    ).toBeVisible();
  });

  test("an undo after more was written is refused", async ({ app, notes }) => {
    await notes.open(CLASS);
    await edit(notes);
    await notes.goToEnd();
    await notes.text.pressSequentially("!");
    await app.button("Rückgängig", app.toasts).click();
    await expect(
      app.toasts.getByText(/^Lässt sich nicht mehr rückgängig machen/),
    ).toBeVisible();
    await notes.expectStored(`${moved}!`);
  });

  test("an edit that hits no link says nothing", async ({ app, notes }) => {
    await notes.open("@[MA3 Ue 2.1] @[PHY SU]");
    await edit(notes);
    await expect(app.toasts.getByText(/in den Notizen/)).toHaveCount(0);
  });

  test("a deleted class: its message counts the links that lead nowhere now", async ({
    app,
    notes,
  }) => {
    await notes.open(`${CLASS} @[MA3 Ue 2.1] @[MA3]`);
    const editor = await openEditor(notes);
    await editor.press("Termin löschen");
    await expect(
      app.toasts.getByText("Termin aus „BEI3“ gelöscht."),
    ).toBeVisible();
    await expect(
      app.toasts.getByText("2 Links in den Notizen zeigen jetzt ins Leere."),
    ).toBeVisible();
    await app.button("Rückgängig", app.toasts).click();
    await expect(notes.chip("MA3 Ue Di 27.10.")).toBeVisible();
    await notes.expectStored(`${CLASS} @[MA3 Ue 2.1] @[MA3]`);
  });

  test("switching a class off touches no link and says nothing", async ({
    app,
    notes,
  }) => {
    await notes.open(CLASS);
    await app.block("MA3 Ue · 2.1").click();
    await app.button("Termin ausschalten").click();
    await expect(notes.chip("MA3 Ue 2.1 Di 27.10.")).toBeVisible();
    await notes.expectStored(CLASS);
    await expect(app.toasts.getByText(/Notizen/)).toHaveCount(0);
  });
});

test.describe("a class and its notes", () => {
  const NOTED =
    "# Übungen\n- [x] Blatt 3 @[2026-10-20 10:00 MA3 Ue 2.1], mit @[MA3 Ue 2.1]\n@[MA3] lesen\n@[PHY]";
  const linesIn = (notes: Notes) =>
    notes.app.dialog.getByRole("button", { name: /Zur Notiz$/ });

  test("a block says that it is mentioned; in the general view only by links to every date", async ({
    app,
    notes,
  }) => {
    await notes.open("@[2026-10-20 10:00 MA3 Ue 2.1] @[PHY Pr]");
    const noted = (start: string) =>
      expect(app.block(start)).toHaveAccessibleName(/In den Notizen erwähnt/);
    const not = (start: string) =>
      expect(app.block(start)).not.toHaveAccessibleName(
        /In den Notizen erwähnt/,
      );
    await noted("MA3 Ue · 2.1");
    await not("MA3 Ue · 2.2");
    await noted("PHY Pr · 2.1");
    await app.tab("Allgemein").click();
    await not("MA3 Ue · 2.1");
    await noted("PHY Pr · 2.1");
  });

  test("the details list each line once, without the link itself, with its heading", async ({
    app,
    notes,
  }) => {
    await notes.open(NOTED);
    await app.block("MA3 Ue · 2.1").click();
    await expect(app.dialog).toContainText("In den Notizen");
    await expect(linesIn(notes)).toHaveCount(2);
    await expect(linesIn(notes).first()).toHaveAccessibleName(
      /^Erledigt Blatt 3, mit MA3 Ue 2\.1 ?Übungen ?Zur Notiz$/,
    );
    await expect(linesIn(notes).last()).toHaveAccessibleName(
      /^lesen ?Übungen ?Zur Notiz$/,
    );
    await expect(app.button("In den Notizen erwähnen")).toHaveCount(0);
  });

  test("a mention starts a task at the end, on a locked profile, too", async ({
    app,
    notes,
  }) => {
    await notes.open("Anfang", {
      profiles: [{ ...plan(), locked: true }],
    });
    await app.block("PHY SU").click();
    await app.button("In den Notizen erwähnen").click();
    const text = "Anfang\n- [ ] @[2026-10-21 09:00 PHY SU] ";
    await expect(notes.text).toHaveValue(text);
    await expect(notes.text).toBeFocused();
    await notes.expectMarked(text.length);
    await notes.expectStored(text);
  });

  test("a mention that would be too long is refused", async ({
    app,
    notes,
  }) => {
    await notes.open(alike(LIMIT - 10));
    await app.block("PHY SU").click();
    await app.button("In den Notizen erwähnen").click();
    await expect(
      app.toasts.getByText("Grenze erreicht: 1.000.000 Zeichen."),
    ).toBeVisible();
    await notes.expectStored(alike(LIMIT - 10));
  });

  test("without a date there is nothing to mention", async ({ app, notes }) => {
    await notes.open("", {
      profiles: [
        plan([
          subject("PHY", {
            repeat: weekly("wednesday", "A", "09:00–10:30"),
          }),
          subject("BLOCK", { repeat: weekly("other", "A", "10:00–11:30") }),
        ]),
      ],
    });
    await app.block("BLOCK").click();
    await expect(app.button("Termin kopieren")).toBeVisible();
    await expect(app.button("In den Notizen erwähnen")).toHaveCount(0);
    await app.page.keyboard.press("Escape");
    await app.tab("Allgemein").click();
    await app.block("PHY SU").click();
    await expect(app.button("Termin kopieren")).toBeVisible();
    await expect(app.button("In den Notizen erwähnen")).toHaveCount(0);
  });
});

test("the notes are the device's: another profile shows the same", async ({
  app,
  notes,
}) => {
  await notes.open("gemeinsam @[TUT Tu]", {
    profiles: [
      plan(),
      profile("Plan B", [timetable("T", [subject("TUT", { kind: ["Tu"] })])]),
    ],
    active: "Plan B",
  });
  await expect(notes.text).toContainText("gemeinsam");
  await expect(notes.chip("TUT Tu jeder Termin")).toHaveAccessibleDescription(
    "Nächsten Termin im Stundenplan zeigen",
  );
  await expect(app.button(/^Plan B:/)).toBeVisible();
});

test("keys that an input method takes never reach the app", async ({
  notes,
  page,
}) => {
  await notes.open("alt");
  await notes.write();
  const taken = (key: string) =>
    page.locator(":focus").dispatchEvent("keydown", {
      key,
      keyCode: 229,
      which: 229,
      bubbles: true,
      cancelable: true,
    });
  await taken("Escape");
  await expect(notes.text).toBeFocused();
  await notes.insert("Link");
  await notes.field("Adresse").fill("example.org");
  await notes.field("Adresse").focus();
  await taken("Enter");
  await expect(notes.field("Adresse")).toBeFocused();
  await notes.expectStored("alt");
  await notes.field("Adresse").press("Enter");
  await notes.expectStored("alt https://example.org/ ");
});

test("a long link in a class's note wraps in its details, as do a long name, room and lecturer", async ({
  app,
}) => {
  const long = "x".repeat(90);
  const repeat = weekly(
    "wednesday",
    "A",
    "09:00–10:30",
    `R${long}`,
    `L${long}`,
  );
  await app.open({
    profiles: [
      plan([
        subject(`N${long}`, { note: `https://example.org/${long}`, repeat }),
      ]),
    ],
  });
  await app.block(`N${long}`).click();
  const said = app.dialog.getByText(long);
  await expect(said).toHaveCount(4);
  const { x, width } = (await app.dialog.boundingBox())!;
  for (const one of await said.all()) {
    const box = (await one.boundingBox())!;
    expect(box.x).toBeGreaterThan(x);
    expect(box.x + box.width).toBeLessThan(x + width);
    const isCut = (element: Element) =>
      element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1;
    expect(await one.evaluate(isCut)).toBe(false);
  }
});

test.describe("as long as the fields of the insert bar do not load", () => {
  test.use({ expectedErrors: NO_ANSWER });

  for (const what of ["Link", "Termin"] as const)
    test(`${what}: it closes and says so, and one writes on`, async ({
      app,
      notes,
      page,
    }) => {
      let isGone = true;
      await page.route("**/assets/popups-*", (route) =>
        isGone ? route.abort() : route.fallback(),
      );
      await notes.open("eins");
      await notes.write();
      await notes.insert(what);
      await expect(
        app.toasts.getByText(/^Ein Teil der App konnte nicht geladen werden/),
      ).toHaveCount(1);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.keyboard.type(" zwei");
      await notes.expectStored("eins zwei");
      isGone = false;
      const field = what === "Link" ? notes.field("Adresse") : notes.search;
      await expect(async () => {
        await notes.insert(what);
        await expect(field).toBeVisible({ timeout: 1000 });
      }).toPass();
    });
});

test.describe("with the colours of a contrast theme", () => {
  test.use({
    contextOptions: {
      ...WITHOUT_MOTION.contextOptions,
      forcedColors: "active",
    },
  });

  test("the line that “Zur Notiz” has led to is marked", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open("# Übungen\nBlatt 3 @[MA3 Ue 2.1]\nlesen");
    const line = notes.text.getByText("Blatt 3");
    await expect(line).toBeVisible();
    const clip = (await line.boundingBox())!;
    const before = await page.screenshot({ clip });
    await app.block("MA3 Ue · 2.1").click();
    await app.button(/Zur Notiz$/).click();
    await expect(app.dialog).toHaveCount(0);
    await expect
      .poll(async () => (await page.screenshot({ clip })).equals(before))
      .toBe(false);
  });
});

test("the details of a class say which of the tasks that mention it is done, not only by a line through it", async ({
  app,
  notes,
}) => {
  await notes.open("- [ ] Blatt @[MA3 SU]\n- [x] Blatt @[MA3 SU]");
  await app.block("MA3 SU").click();
  const lines = app.dialog.getByRole("listitem");
  await expect(lines).toHaveText([/^Blatt/, /^Blatt/]);
  const [open, done] = await Promise.all(
    [0, 1].map((i) => lines.nth(i).ariaSnapshot()),
  );
  expect(done).not.toBe(open);
});

test("a link that shows a class leads the focus there, too, for whoever does not see its light", async ({
  app,
  notes,
}) => {
  await notes.open("Protokoll @[PHY Pr 2.1]");
  await notes.chip("PHY Pr 2.1 jeder Termin").press("Enter");
  await expect(app.block("PHY Pr")).toBeFocused();
});

test("a heading in the notes is one to a screen reader, too, which can jump to it", async ({
  notes,
}) => {
  await notes.open("# Klausuren\nLernen");
  await notes.isRead();
  await expect(
    notes.app.page.getByRole("heading", { name: "Klausuren" }),
  ).toHaveCount(1);
});

test("a link to every date of a class held twice a week leads the focus to the next one, not to one that is over", async ({
  app,
  notes,
}) => {
  // Today is Wednesday.
  const twice = [
    subject("PHY", { repeat: weekly("monday", "A", "08:00–09:30") }),
    subject("PHY", { repeat: weekly("thursday", "A", "10:00–11:30") }),
  ];
  await notes.open("Protokoll @[PHY SU]", { profiles: [plan(twice)] });
  const chip = notes.chip("PHY SU jeder Termin");
  await expect(chip).toHaveAttribute(
    "title",
    "Nächsten Termin im Stundenplan zeigen",
  );
  await chip.press("Enter");
  await expect(app.grid.locator(":focus")).toHaveAccessibleName(/^PHY SU Do/);
});
