import type { Page } from "@playwright/test";
import sharp from "sharp";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  BEI3,
  CATALOG,
  profile,
  storedEntries,
  SUBJECTS,
  timetable,
  type Stored,
} from "./data";
import { refuse } from "./data-tools";
import { breakApp, isKept, NO_ANSWER, Site } from "./start";

test.use(WITHOUT_MOTION);

const PLAN: Stored = { profiles: [profile("Plan A", [BEI3])] };
const REFUSED =
  "Dein Browser hat das Speichern abgelehnt; die Änderung ist nach dem Neuladen weg.";

const welcome = (app: App) =>
  app.page.getByRole("heading", { name: "Willkommen bei Zeiteisen" });

/** Every button of the header by its name, in the order Tab goes through them; the week in it belongs to the grid */
const headerButtons = async (page: Page) => {
  const names = await page
    .getByRole("banner")
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map(
        (button) =>
          button.getAttribute("aria-label") ?? button.textContent ?? "",
      ),
    );
  return names
    .map((name) => name.trim())
    .filter((name) => !/Woche|heute|week|today/i.test(name));
};

test.describe("the first visit", () => {
  test("says what the app is and has three ways in, no more", async ({
    app,
    page,
  }) => {
    await app.open({ dates: null });
    await expect(welcome(app)).toBeVisible();
    await expect(
      page.getByText(
        "Probiere Gruppenkombinationen für deinen Stundenplan aus. Alle Daten bleiben in diesem Browser.",
      ),
    ).toBeVisible();
    await expect(app.grid.getByRole("button")).toHaveText([
      "Stundenplan aus dem Katalog wählen",
      "Profil importieren…",
      "Leeren Stundenplan anlegen",
    ]);
    await expect.poll(() => headerButtons(page)).toEqual(["Einstellungen"]);
    await expect(page).toHaveTitle("Zeiteisen");
    await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
    await expect
      .poll(async () => JSON.parse((await app.stored("tt.profiles.v1"))!))
      .toEqual([profile("Profil")]);
    expect(JSON.parse((await app.stored("tt.active.v1"))!)).toBe("Profil");
  });

  test("the ways lead into their dialogs and back to their buttons", async ({
    app,
    page,
  }) => {
    await app.open();
    for (const [way, title] of [
      ["Stundenplan aus dem Katalog wählen", "Stundenpläne hinzufügen"],
      ["Profil importieren…", "Profil importieren"],
    ]) {
      await app.button(way).click();
      await expect(page.getByRole("dialog", { name: title })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(app.dialog).toHaveCount(0);
      await expect(app.button(way)).toBeFocused();
    }
  });

  test("an empty timetable is there at once, with the groups open beside it", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.button("Leeren Stundenplan anlegen").click();
    await expect(
      page.getByRole("heading", { name: "Neuer Stundenplan" }),
    ).toBeVisible();
    await expect(app.button("Fach hinzufügen")).toBeVisible();
    await expect(app.button("Gruppen")).toHaveAttribute("aria-pressed", "true");
    await expect(
      app.button("Profil: Profil wechseln und exportieren"),
    ).toBeVisible();
    await page.reload();
    await expect(app.button("Gruppen")).toBeVisible();
    await expect(welcome(app)).toHaveCount(0);
  });

  test("notes can be written before there is a timetable, and stay within reach", async ({
    app,
    page,
  }) => {
    await app.open();
    await expect(welcome(app)).toBeVisible();
    // The key belongs to a part that comes right after the first picture.
    await expect(async () => {
      await page.keyboard.press("n");
      await expect(app.notes).toBeFocused({ timeout: 500 });
    }).toPass();
    await app.notes.fill("Rückmeldung");
    await expect.poll(() => app.stored("tt.notes.v1")).toBe('"Rückmeldung"');
    await expect(app.notes).toBeFocused();
    await page.reload();
    await expect(app.button("Notizen")).toBeVisible();
    await expect(welcome(app)).toHaveCount(0);
  });

  for (const [what, stored] of [
    ["notes", { profiles: [profile("Profil")], notes: "Rückmeldung" }],
    ["a second profile", { profiles: [profile("Profil"), profile("B")] }],
    ["a locked profile", { profiles: [profile("Profil", [], true)] }],
    ["a timetable", { profiles: [profile("Profil", [timetable("A", [])])] }],
  ] as [string, Stored][])
    test(`is over once there is ${what}`, async ({ app }) => {
      await app.open(stored);
      await expect(app.button("Gruppen")).toBeVisible();
      await expect(app.button("Notizen")).toBeVisible();
      await expect(welcome(app)).toHaveCount(0);
    });
});

test("the header: the profile, its lock, groups, notes and settings", async ({
  app,
  page,
}) => {
  await app.open(PLAN);
  await expect
    .poll(() => headerButtons(page))
    .toEqual([
      "Plan A: Profil wechseln und exportieren",
      "Profil gegen Änderungen sperren",
      "Gruppen",
      "Notizen",
      "Einstellungen",
    ]);
  // Who lands on a wide screen has the notes beside the week.
  await expect(app.button("Notizen")).toHaveAttribute("aria-pressed", "true");
  await expect(app.button("Notizen")).toHaveAttribute("aria-keyshortcuts", "n");
  await expect(app.button("Gruppen")).toHaveAttribute("aria-pressed", "false");
  await expect(app.button("Einstellungen")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(
    app.button("Profil gegen Änderungen sperren"),
    "its name says what a press does, a state beside it would contradict it",
  ).not.toHaveAttribute("aria-pressed");
});

test.describe("on a wide screen", () => {
  test.use({ catalog: CATALOG });
  const notes = (app: App) => app.button("Notizen");

  test("the notes stand beside the week each time the app starts, and can be closed", async ({
    app,
    page,
  }) => {
    await app.open(PLAN);
    await expect(app.notes).toBeVisible();
    await app.button("Schließen").click();
    await expect(app.notes).toHaveCount(0);
    await expect(notes(app)).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(app.notes).toBeVisible();
  });

  test("they come once the first visit has brought a timetable", async ({
    app,
  }) => {
    await app.open();
    await app.button("Stundenplan aus dem Katalog wählen").click();
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await app.button("Hinzufügen", app.dialog).click();
    await expect(app.block("PHY SU")).toBeVisible();
    await expect(notes(app)).toHaveAttribute("aria-pressed", "true");
    await expect(app.notes).toBeVisible();
  });
});

test.describe("the language", () => {
  const prefer = (page: Page, languages: string[]) =>
    page.addInitScript((languages) => {
      Object.defineProperty(navigator, "languages", { get: () => languages });
    }, languages);
  const speaks = async (page: Page, language: "de" | "en") => {
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(
      page.getByRole("button", {
        name: language === "de" ? "Einstellungen" : "Settings",
      }),
    ).toBeVisible();
  };

  for (const [languages, language] of [
    [["fr-FR", "de-AT", "en"], "de"],
    [["fr", "EN-us", "de"], "en"],
    [["fr", "it"], "en"],
  ] as const)
    test(`a browser that wants ${languages.join(", ")} gets ${language}, and nothing is stored`, async ({
      app,
      page,
    }) => {
      await prefer(page, [...languages]);
      await app.open(PLAN);
      await speaks(page, language);
      expect(await app.stored("PARAGLIDE_LOCALE")).toBeNull();
    });

  test("a chosen one holds whatever the browser wants, one unknown counts as none", async ({
    app,
    page,
  }) => {
    await app.open({ ...PLAN, raw: { PARAGLIDE_LOCALE: "en" } });
    await speaks(page, "en");
    // Else the page would see its storage change and might start anew at the same time.
    await page.goto("about:blank");
    await app.open({ ...PLAN, raw: { PARAGLIDE_LOCALE: "fr" } });
    await speaks(page, "de");
  });

  test("is changed in the settings and kept", async ({ app, page }) => {
    await app.open(PLAN);
    await app.openSettings("Allgemein");
    await app.tab("English").click();
    await speaks(page, "en");
    expect(await app.stored("PARAGLIDE_LOCALE")).toBe("en");
    await page.reload();
    await speaks(page, "en");
    await page.getByRole("button", { name: "Settings" }).click();
    await page
      .getByRole("navigation", { name: "Settings" })
      .getByRole("button", { name: "General" })
      .click();
    await app.tab("Deutsch").click();
    await speaks(page, "de");
    expect(await app.stored("PARAGLIDE_LOCALE")).toBe("de");
  });

  // What it says and which language is shown then: `data-settings`.
  test("that the browser refuses to store takes nothing along that is in this tab only", async ({
    app,
    page,
  }) => {
    await app.open(PLAN);
    await refuse(page, { write: ["*"] });
    await app.button("Profil gegen Änderungen sperren").click();
    await app.openSettings("Allgemein");
    await app.tab("English").click();
    await expect(
      app.page.getByText(/^Dein Browser hat|^Your browser/),
    ).not.toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      app.button(
        /^(Profil für Änderungen entsperren|Unlock the profile for changes)$/,
      ),
    ).toBeVisible();
  });

  test.describe("in English", () => {
    test.use({ locale: "en-US" });
    test("the first visit and the header speak English", async ({
      app,
      page,
    }) => {
      await app.open();
      await expect(
        page.getByRole("heading", { name: "Welcome to Zeiteisen" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Try out group combinations for your timetable. All data stays in this browser.",
        ),
      ).toBeVisible();
      await expect(app.grid.getByRole("button")).toHaveText([
        "Pick a timetable from the catalog",
        "Import profile…",
        "Create an empty timetable",
      ]);
      await app.button("Create an empty timetable").click();
      await expect
        .poll(() => headerButtons(page))
        .toEqual([
          "Profile: Switch and export profiles",
          "Lock the profile against changes",
          "Groups",
          "Notes",
          "Settings",
        ]);
      await expect(
        page.getByRole("heading", { name: "New timetable" }),
      ).toBeVisible();
    });
  });
});

test.describe("a storage that refuses", () => {
  test("says so again once something was stored in between, by whichever tab", async ({
    app,
    page,
    context,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [BEI3]), profile("Plan B")],
      active: "Plan A",
    });
    await expect(app.block("MA3 SU")).toBeVisible();
    const other = await context.newPage();
    await other.goto("/");
    await expect(app.inTab(other).block("MA3 SU")).toBeVisible();
    await refuse(page, { write: ["*"] });
    const refused = app.toasts.getByText(REFUSED);
    await app.button("Profil gegen Änderungen sperren").click();
    await expect(refused).toHaveCount(1);
    await expect(refused, "it goes by itself").toHaveCount(0, {
      timeout: 15_000,
    });
    await app.button("Profil für Änderungen entsperren").click();
    await expect(app.button("Profil gegen Änderungen sperren")).toBeVisible();
    await expect(refused, "it was said").toHaveCount(0);

    await app.inTab(other).button("Profil gegen Änderungen sperren").click();
    await expect(
      app.button("Profil für Änderungen entsperren"),
      "what the other tab stores is taken over",
    ).toBeVisible();
    await app.button("Profil für Änderungen entsperren").click();
    await expect(refused).toHaveCount(1);
  });

  test("one that is shut altogether: the app starts and works in this tab", async ({
    app,
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await expect(welcome(app)).toBeVisible();
    await app.button("Leeren Stundenplan anlegen").click();
    await expect(
      page.getByRole("heading", { name: "Neuer Stundenplan" }),
    ).toBeVisible();
    await expect(app.toasts.getByText(REFUSED)).toHaveCount(1);
  });
});

test("a start writes nothing that it only read: another tab may have changed it meanwhile", async ({
  app,
  page,
}) => {
  await page.addInitScript(() => {
    const written: string[] = ((window as { written?: string[] }).written = []);
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) written.push(key);
      setItem.call(this, key, value);
    };
  });
  await app.open({
    ...PLAN,
    active: "Plan A",
    notes: "Blatt 3",
    raw: { PARAGLIDE_LOCALE: "de" },
  });
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(page.getByText("Blatt 3")).toBeVisible();
  await expect(app.button("Einstellungen")).toBeEnabled();
  // The catalog's own copy may be new.
  expect(
    await page.evaluate(() =>
      (window as { written?: string[] }).written!.filter(
        (key) => key !== "tt.catalog.v1",
      ),
    ),
  ).toEqual([]);
});

test("the height of the strip that notes once had is forgotten, all else stays", async ({
  app,
}) => {
  await app.open({
    ...PLAN,
    raw: { "tt.notesstrip.v1": "200", "tt.unknown.v9": "x" },
  });
  await expect(app.block("MA3 SU")).toBeVisible();
  expect(await app.stored("tt.notesstrip.v1")).toBeNull();
  expect(await app.stored("tt.unknown.v9")).toBe("x");
});

test.describe("an app that cannot start", () => {
  test.use({ expectedErrors: /./ });

  test("says so, saves a backup and deletes what keeps it from starting", async ({
    app,
    page,
  }) => {
    await breakApp(page);
    await app.open({ ...PLAN, active: "Plan A", notes: "Blatt 3" });
    await expect(page.getByText("Etwas ist schiefgelaufen")).toBeVisible();
    await expect(
      page.getByText(
        "Ein Teil der App konnte nicht geladen werden. Vielleicht bist du offline, oder es gibt eine neue Version. Deine Daten sind auf diesem Gerät sicher.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Hilft Neuladen nicht: Speichere eine Sicherung und lösche dann, was den Start verhindert.",
      ),
    ).toBeVisible();
    await expect(app.button("Neu laden")).toBeVisible();

    const { name, text } = await app.download(
      app.button("Sicherung speichern"),
    );
    expect(name).toMatch(/\.backup$/);
    expect(JSON.parse(text)).toMatchObject({
      profiles: [{ name: "Plan A" }],
      notes: "Blatt 3",
    });

    await app.button("Daten löschen…").click();
    await expect(app.button("Löschen")).toBeDisabled();
    await page.getByRole("checkbox", { name: "Notizen" }).click();
    const loaded = page.waitForEvent("load");
    await app.button("Löschen").click();
    await loaded;
    expect(await app.stored("tt.notes.v1")).toBeNull();
    expect(await app.stored("tt.profiles.v1")).toContain("Plan A");
  });

  test("tells a screen reader, too, that it starts anew after a deletion", async ({
    app,
    page,
  }) => {
    await breakApp(page);
    await app.open({ ...PLAN, notes: "Blatt 3" });
    await app.button("Daten löschen…").click();
    await page.getByRole("checkbox", { name: "Notizen" }).click();
    // While a page is awaited only the page itself can tell.
    await page.evaluate(() => {
      new MutationObserver(() => {
        for (const said of document.querySelectorAll("[role=alert]"))
          if (!said.closest("[inert]")) sessionStorage.heard = said.textContent;
      }).observe(document, { subtree: true, childList: true });
    });
    const loaded = page.waitForEvent("load");
    await app.button("Löschen").click();
    await loaded;
    expect(await page.evaluate(() => sessionStorage.heard as string)).toBe(
      "Die App startet neu…",
    );
  });

  test("saves a backup also where the stand-in for `Temporal` is what does not come", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await site.remember(page.context(), PLAN);
    const html = await (await fetch(site.url)).text();
    const [, file] = /data-temporal="([^"]+)"/.exec(html)!;
    site.isMissing = (path) => path === file;
    await page.addInitScript(() => {
      delete (globalThis as { Temporal?: unknown }).Temporal;
    });
    await page.goto(site.url);
    await expect(page.getByText("Etwas ist schiefgelaufen")).toBeVisible();
    const { name, text } = await app.download(
      app.button("Sicherung speichern"),
    );
    expect(name).toMatch(/^zeiteisen-\d{4}-\d\d-\d\d\.backup$/);
    expect(JSON.parse(text)).toMatchObject({ profiles: [{ name: "Plan A" }] });
  });

  test("says so if the browser refuses to delete, and all of it stays", async ({
    app,
    page,
  }) => {
    await breakApp(page);
    await app.open({ ...PLAN, notes: "Blatt 3" });
    await app.button("Daten löschen…").click();
    await page.getByRole("checkbox", { name: "Notizen" }).click();
    await refuse(page, { remove: ["tt.notes.v1"] });
    await app.button("Löschen").click();
    await expect(page.getByRole("alert")).toHaveText(
      "Dein Browser hat das Löschen abgelehnt.",
    );
    expect(await app.stored("tt.notes.v1")).toContain("Blatt 3");
  });

  test("says so if what the browser refused to store finds no room after a deletion either, and keeps it", async ({
    app,
    page,
  }) => {
    await app.open({ ...PLAN, notes: "Blatt 3" });
    await refuse(page, { write: ["tt.profiles.v1"] });
    await app.button("Profil gegen Änderungen sperren").click();
    await expect(app.toasts.getByText(REFUSED)).toHaveCount(1);
    // What the notes come across as they open again
    await page.evaluate(() => {
      window.ResizeObserver = class {
        constructor() {
          throw new Error("broken");
        }
      } as unknown as typeof ResizeObserver;
    });
    await app.button("Notizen").click();
    await app.button("Notizen").click();
    await expect(page.getByText("Etwas ist schiefgelaufen")).toBeVisible();
    await app.button("Daten löschen…").click();
    await page.getByRole("checkbox", { name: "Notizen" }).click();
    await app.button("Löschen").click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(REFUSED);
    expect(await app.stored("tt.notes.v1")).toBeNull();
    const { text } = await app.download(app.button("Sicherung speichern"));
    expect(JSON.parse(text)).toMatchObject({ profiles: [{ locked: true }] });
  });

  test("does not call the data safe on this device while a refused change is only in this tab", async ({
    app,
    page,
  }) => {
    await app.open({ ...PLAN, notes: "Blatt 3" });
    await refuse(page, { write: ["tt.profiles.v1"] });
    await app.button("Profil gegen Änderungen sperren").click();
    await expect(app.toasts.getByText(REFUSED)).toHaveCount(1);
    await page.evaluate(() => {
      window.ResizeObserver = class {
        constructor() {
          throw new Error("broken");
        }
      } as unknown as typeof ResizeObserver;
    });
    await app.button("Notizen").click();
    await app.button("Notizen").click();
    await expect(page.getByText("Etwas ist schiefgelaufen")).toBeVisible();
    // “Neu laden” stands right below, and the change is gone with it.
    await expect(app.button("Neu laden")).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(
      "Deine Daten sind auf diesem Gerät sicher",
    );
  });

  const isScript = (path: string) => /^\/assets\/.*entry.*\.js$/.test(path);
  const SAYS =
    "Zeiteisen startet nicht.Zeiteisen does not start.Neu laden · Reload";

  test("the page itself says so if the app's script does not come, and loads it again", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await site.remember(page.context(), PLAN);
    site.isMissing = isScript;
    // What stands behind the `#` may be a link: the page has to keep it.
    await page.goto(`${site.url}#anything`);
    await expect(page.getByRole("main")).toHaveText(SAYS);
    site.isMissing = () => false;
    await app.button("Neu laden · Reload").click();
    await expect(app.block("MA3 SU")).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
  });

  test("the page itself says so if the app's script breaks", async ({
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    site.added = (path) => (isScript(path) ? "\n)no script(" : "");
    await page.goto(site.url);
    await expect(page.getByRole("main")).toHaveText(SAYS);
  });

  test("the button of that page holds its words with text of 200 % on a phone", async ({
    app,
    page,
    baseURL,
  }) => {
    // All sizes there grow with the text: that is the same as a phone of 360 px that shrinks.
    await page.setViewportSize({ width: 180, height: 370 });
    await using site = await Site.start(baseURL!);
    site.isMissing = isScript;
    await page.goto(site.url);
    const sticksOut = await app
      .button("Neu laden · Reload")
      .evaluate((button) => {
        const words = document.createRange();
        words.selectNodeContents(button);
        return (
          words.getBoundingClientRect().height -
          button.getBoundingClientRect().height
        );
      });
    expect(sticksOut).toBeLessThanOrEqual(0);
  });
});

test.describe("what others see of it", () => {
  type Tags = Record<string, string>;
  /** As the reader of a chat app, which runs no script */
  const tagsOf = (html: string): Tags => {
    const tags: Tags = {};
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/g)) {
      const name = /\b(?:property|name)="([^"]*)"/.exec(tag)?.[1];
      const content = /\bcontent="([^"]*)"/.exec(tag)?.[1];
      if (name && content !== undefined && !(name in tags))
        tags[name] = content;
    }
    tags.title = /<title>([^<]*)<\/title>/.exec(html)![1];
    return tags;
  };

  for (const { address, title, description, alt } of [
    {
      address: "/",
      title: "Zeiteisen",
      description: "Stundenplan-Kombinationen ausprobieren",
      alt: "Zeiteisen: Gruppen kombinieren, Stundenplan ausprobieren",
    },
    {
      address: "/s/",
      title: "Stundenplan geteilt · Zeiteisen",
      description: "Öffnen, um die Gruppen anzusehen",
      alt: "Zeiteisen: ein geteilter Stundenplan",
    },
  ])
    test(`the preview of a link to ${address}`, async ({ request }) => {
      const answer = await request.get(address);
      expect(answer.status()).toBe(200);
      const tags = tagsOf(await answer.text());
      expect(tags).toMatchObject({
        "og:type": "website",
        "og:site_name": "Zeiteisen",
        "og:locale": "de_DE",
        "og:title": title,
        "og:description": description,
        description,
        "og:image:width": "1200",
        "og:image:height": "630",
        "og:image:alt": alt,
        "twitter:card": "summary_large_image",
      });
      expect(tags["og:url"]).toMatch(new RegExp(`${address}$`));
      const image = await request.get(
        new URL(tags["og:image"], answer.url()).pathname,
      );
      expect(await sharp(await image.body()).metadata()).toMatchObject({
        width: 1200,
        height: 630,
      });
    });

  test("/ and /s/ have pictures of their own", async ({ request }) => {
    const [home, shared] = await Promise.all(
      ["/", "/s/"].map(async (address) =>
        tagsOf(await (await request.get(address)).text()),
      ),
    );
    expect(home["og:image"]).not.toBe(shared["og:image"]);
  });
});

test("a tab has its icon in Safari before 26, too, which draws none from an SVG", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const icons = await page
    .locator("link[rel~=icon]")
    .evaluateAll((links: HTMLLinkElement[]) => links.map(({ href }) => href));
  const types = await Promise.all(
    icons.map(
      async (icon) => (await request.get(icon)).headers()["content-type"],
    ),
  );
  expect(types).toContainEqual(
    expect.stringMatching(/^image\/(png|x-icon|vnd\.microsoft\.icon)/),
  );
});

test("it can be installed, and is the same app for who has it already", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const address = (selector: string) =>
    page.locator(selector).evaluate((link: HTMLLinkElement) => link.href);
  const url = await address("link[rel=manifest]");
  const manifest = await (await request.get(url)).json();
  expect(manifest).toMatchObject({
    name: "Zeiteisen",
    short_name: "Zeiteisen",
    // As the preview of a link
    lang: "de",
    description: "Stundenplan-Kombinationen ausprobieren",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
  });
  const home = new URL("/", page.url()).href;
  expect(new URL(manifest.start_url, url).href).toBe(home);
  expect(new URL(manifest.scope, url).href).toBe(home);
  expect(
    new URL(manifest.id ?? manifest.start_url, home).href,
    "another identity would be a second app beside the installed one",
  ).toBe(home);

  type Icon = { src: string; sizes: string; type: string; purpose?: string };
  const icons: Icon[] = manifest.icons;
  for (const { src, sizes, type } of icons.filter(
    ({ type }) => type === "image/png",
  )) {
    const icon = await request.get(new URL(src, url).href);
    expect(icon.headers()["content-type"]).toBe(type);
    const { width, height } = await sharp(await icon.body()).metadata();
    expect(`${width}x${height}`).toBe(sizes);
  }
  for (const [purpose, sizes] of [
    ["any", "192x192"],
    ["any", "512x512"],
    ["maskable", "512x512"],
    ["monochrome", "512x512"],
  ])
    expect(
      icons.some(
        (icon) => (icon.purpose ?? "any") === purpose && icon.sizes === sizes,
      ),
      `${purpose} ${sizes}`,
    ).toBe(true);

  const touch = sharp(
    await (
      await request.get(await address("link[rel=apple-touch-icon]"))
    ).body(),
  );
  expect(await touch.metadata()).toMatchObject({ width: 180, height: 180 });
  expect(
    (await touch.stats()).isOpaque,
    "iOS puts black behind what is transparent",
  ).toBe(true);
});

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const HINT =
  "Füge Zeiteisen zum Home-Bildschirm hinzu: Safari löscht die Daten von Websites, die du 7 Tage nicht geöffnet hast. Die App dort beginnt leer: Nimm deine Daten mit einer Sicherung mit.";

for (const { what, userAgent, fingers = 5, installed, says } of [
  { what: "an iPhone", userAgent: IPHONE, says: true },
  { what: "an iPad, which calls itself a Mac", userAgent: MAC, says: true },
  { what: "a Mac", userAgent: MAC, fingers: 0, says: false },
  {
    what: "an iPhone with the app on its home screen",
    userAgent: IPHONE,
    installed: true,
    says: false,
  },
])
  test.describe(`on ${what}`, () => {
    test.use({ userAgent });
    test(
      says
        ? "one is told once to install it, and that data goes otherwise"
        : "nothing is said about installing",
      async ({ app, page }) => {
        await page.addInitScript(
          ({ fingers, installed }) => {
            for (const [name, value] of Object.entries({
              maxTouchPoints: fingers,
              platform: "MacIntel",
              standalone: installed,
            }))
              Object.defineProperty(navigator, name, { value });
          },
          { fingers, installed },
        );
        await app.open(PLAN);
        await expect(app.block("MA3 SU")).toBeVisible();
        await expect(app.button("Einstellungen")).toBeEnabled();
        const hint = app.toasts.getByText(HINT);
        if (!says) {
          await expect(hint).toHaveCount(0);
          expect(await app.stored("tt.ioshint.v1")).toBeNull();
          return;
        }
        await expect(hint).toBeVisible();
        await expect.poll(() => app.stored("tt.ioshint.v1")).toBe("shown");
        await app.toasts.getByRole("button").click();
        await expect(hint).toHaveCount(0);
        await page.reload();
        await expect(app.block("MA3 SU")).toBeVisible();
        await expect(app.button("Einstellungen")).toBeEnabled();
        await expect(hint).toHaveCount(0);
      },
    );
  });

test.describe("while the hint to install stands", () => {
  test.use({ userAgent: IPHONE });
  test("it follows the language, and nothing in the app warns", async ({
    app,
    page,
  }) => {
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning" && !/Playwright/.test(message.text()))
        warnings.push(message.text());
    });
    await app.open(PLAN);
    await expect(app.toasts.getByText(HINT)).toBeVisible();
    await app.openSettings("Allgemein");
    await app.tab("English").click();
    await expect(page.getByText(/^Add Zeiteisen to your home/)).toBeVisible();
    await expect(page.getByText(HINT)).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(warnings).toEqual([]);
  });
});

test.describe("with a timetable on an iPhone", () => {
  test.use({ userAgent: IPHONE });
  test("the hint to install says to take the data along, as the app on the home screen begins without them", async ({
    app,
    page,
  }) => {
    await app.open(PLAN);
    await expect(app.toasts.getByText(/Home-Bildschirm/)).toBeVisible();
    await expect(app.toasts).toContainText(/Sicherung|mitnehmen|leer/);
    await expect(page.getByText("MA3").first()).toBeVisible();
  });
});

for (const [way, callOff] of [
  ["Escape", (app: App) => app.page.keyboard.press("Escape")],
  ["a press elsewhere", (app: App) => app.grid.getByText("08").first().click()],
] as const)
  test(`a class called off with ${way} before the rest of the app is there does not open later`, async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    const html = await (await fetch(site.url)).text();
    site.hold((path) => path.startsWith("/assets/") && !html.includes(path));
    await site.remember(page.context(), PLAN);
    await page.goto(site.url, { waitUntil: "commit" });
    await app.block("PHY SU").click();
    await callOff(app);
    site.release();
    await expect(
      app.button("Plan A: Profil wechseln und exportieren"),
    ).toBeEnabled();
    const opens = app.dialog.waitFor({ timeout: 2000 });
    expect(
      await opens.then(
        () => "the class opens",
        () => "nothing opens",
      ),
    ).toBe("nothing opens");
  });

test("what was off, partly on and in which week is there again after a reload", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("BEI3", SUBJECTS, { off: [0] })])],
  });
  await expect(app.block("PHY SU")).toBeVisible();
  await page.reload();
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(app.block("MA3 SU")).toHaveCount(0);
});

test.describe("on a network that loses a file", () => {
  test.use({ expectedErrors: NO_ANSWER });

  test("the app gets its look once the style sheet can be had, without a reload by hand", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await site.remember(page.context(), PLAN);
    site.isCutOff = (path) => path.endsWith(".css");
    await page.goto(site.url);
    await expect(app.block("SEM")).toBeVisible();
    await expect(app.grid).toHaveCSS("display", "block");
    site.isCutOff = () => false;
    await expect(app.grid).toHaveCSS("display", "flex", { timeout: 10_000 });
  });

  test("a font that does not come changes nothing: the app starts, once, and says nothing", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await site.remember(page.context(), PLAN);
    site.isCutOff = (path) => path.endsWith(".woff2");
    await page.goto(site.url);
    await expect(
      app.button("Plan A: Profil wechseln und exportieren"),
    ).toBeEnabled();
    await page.waitForLoadState("networkidle");
    await expect(app.block("PHY SU")).toBeVisible();
    await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
    expect(site.requests.filter((path) => path === "/")).toHaveLength(1);
  });
});

test.describe("a catalog on the person's own computer", () => {
  test.use({ serviceWorkers: "allow", expectedErrors: NO_ANSWER });

  // Chrome asks for leave to reach this computer, but only when the page itself wants to.
  test("is asked by the page, not by the service worker", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await using own = await Site.start(baseURL!);
    own.headers = { "access-control-allow-origin": "*" };
    // A name that is not this computer's, though it leads here
    const origin = site.origin.replace("127.0.0.1", "zeiteisen.localhost");
    const catalogUrl = `${own.url}catalog/`;
    await page.context().unroute("**/catalog/**");
    await page.context().setStorageState({
      cookies: [],
      origins: [
        { origin, localStorage: storedEntries({ ...PLAN, catalogUrl }) },
      ],
    });
    await page.goto(origin);
    await isKept(page);
    const asked = page.waitForResponse(`${catalogUrl}index.json`);
    await page.reload();
    await expect(app.block("PHY SU")).toBeVisible();
    expect(
      await page.evaluate(() => !!navigator.serviceWorker.controller),
    ).toBe(true);
    expect((await asked).fromServiceWorker()).toBe(false);
  });
});

test.describe("a browser without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("is told that the app needs it", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("noscript p").first()).toBeVisible();
  });
});
