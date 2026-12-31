import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile, type Stored } from "./data";
import { refuse } from "./data-tools";
import { breakApp, isKept, lookForUpdate, NO_ANSWER, Site } from "./start";
import { comeBackAt } from "./time";

// How a new version comes; with two real builds in `start-upgrade`.

test.use({
  ...WITHOUT_MOTION,
  serviceWorkers: "allow",
  expectedErrors: NO_ANSWER,
});

const UPDATE = "Eine neue Version ist verfügbar.";
const PLAN: Stored = {
  profiles: [profile("Plan A", [BEI3])],
  active: "Plan A",
};

const offer = (app: App) => app.toasts.getByText(UPDATE, { exact: true });
const accept = (app: App) => app.button("Neu laden", app.toasts).click();
const showsPlan = (app: App) => expect(app.block("PHY SU")).toBeVisible();

/** Something that a page loses by being loaded again */
const mark = (page: Page) =>
  page.evaluate(() => void ((window as { mark?: true }).mark = true));
const isMarked = (page: Page) =>
  page
    .evaluate(() => (window as { mark?: true }).mark === true)
    // It is being loaded.
    .catch(() => false);

const isWaiting = (page: Page) =>
  page.evaluate(
    async () => !!(await navigator.serviceWorker.getRegistration())?.waiting,
  );

let version = 0;
function publish(site: Site) {
  version += 1;
  const change = `\n// Version ${version}`;
  site.added = (path) => (path === "/sw.js" ? change : "");
}

/** The app is on the device and runs from there. */
async function installed(site: Site, page: Page) {
  await site.remember(page.context(), PLAN);
  await page.goto(site.url);
  await isKept(page);
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
}

test("a new version waits until it is wanted, then the page is the new one", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  await showsPlan(app);
  await mark(page);
  publish(site);
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  await app.button("Nächste Woche").click();
  await expect(app.button(/KW 44/)).toBeVisible();
  expect(await isMarked(page), "nothing reloads by itself").toBe(true);
  await accept(app);
  await expect.poll(() => isMarked(page)).toBe(false);
  await showsPlan(app);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { active, waiting } = await navigator.serviceWorker.ready;
        return { active: active?.state, waiting: waiting?.state };
      }),
    )
    .toEqual({ active: "activated", waiting: undefined });
  await expect(offer(app)).toHaveCount(0);
});

test("the button in the settings fetches a new version and loads the page as it", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  await app.openSettings("Über");
  const button = app.button("App aktualisieren");
  await mark(page);
  await button.click();
  await expect(
    app.toasts.getByText("Du hast die neueste Version."),
  ).toBeVisible();

  site.isDown = true;
  await button.click();
  await expect(
    app.toasts.getByText(/^Aktualisieren fehlgeschlagen/),
  ).toBeVisible();
  site.isDown = false;
  expect(await isMarked(page), "there was nothing new").toBe(true);

  publish(site);
  await button.click();
  await expect.poll(() => isMarked(page)).toBe(false);
  await showsPlan(app);
  await expect.poll(() => isWaiting(page)).toBe(false);
});

test("one press lets the new version in, also while the catalog does not answer", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  site.hold((path) => path.startsWith("/catalog/"));
  await page.reload();
  await showsPlan(app);
  publish(site);
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  await mark(page);
  await accept(app);
  await expect.poll(() => isMarked(page), { timeout: 10_000 }).toBe(false);
  await showsPlan(app);
  await expect.poll(() => isWaiting(page)).toBe(false);
});

test("what of the catalog is arriving as the new version is let in is kept all the same", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  await showsPlan(app);
  const file = "/catalog/timetables/EI/BEI5.timetable";
  site.isSlow = (path) => path === file;
  await page.evaluate(
    async (file) => void (await fetch(file, { cache: "no-cache" })),
    file,
  );
  publish(site);
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  await accept(app);
  // Longer than an answer that has not begun is waited for
  await page.waitForTimeout(1500);
  site.release();
  await expect
    .poll(() =>
      page
        .evaluate(async (file) => !!(await caches.match(file)), file)
        // It is being loaded.
        .catch(() => false),
    )
    .toBe(true);
});

test.describe("a version that cannot start", () => {
  test.use({ expectedErrors: /./ });

  test("lets the next one in when it is loaded again", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await installed(site, page);
    await breakApp(page);
    await page.reload();
    await expect(page.getByText("Etwas ist schiefgelaufen")).toBeVisible();
    publish(site);
    await lookForUpdate(page);
    await expect.poll(() => isWaiting(page)).toBe(true);
    await expect(app.button("Daten löschen…")).toBeVisible();
    await mark(page);
    await app.button("Neu laden").click();
    await expect.poll(() => isMarked(page)).toBe(false);
    await expect.poll(() => isWaiting(page)).toBe(false);
  });
});

test("without a network the version in use starts while a new one waits, and the new one once it is let in", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  await showsPlan(app);
  const caches = () =>
    page.evaluate(async () =>
      (await window.caches.keys()).filter((name) => /precache/.test(name)),
    );
  const before = await caches();
  site.isOtherVersion = true;
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  expect(await caches()).toHaveLength(2 * before.length);
  site.isDown = true;
  await page.reload();
  await showsPlan(app);
  await expect(offer(app)).toBeVisible();
  expect(await caches()).toHaveLength(2 * before.length);

  await mark(page);
  await accept(app);
  await expect.poll(() => isMarked(page)).toBe(false);
  await showsPlan(app);
  await expect
    .poll(async () => (await caches()).filter((name) => before.includes(name)))
    .toEqual([]);
  expect(await caches()).toHaveLength(before.length);
  await page.reload();
  await showsPlan(app);
  await app.button("Gruppen").click();
  await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
});

test("a new version is offered on the very first visit, too", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await page.goto(site.url);
  await isKept(page);
  await expect(offer(app), "the first one is no new one").toHaveCount(0);
  await mark(page);
  publish(site);
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  await accept(app);
  await expect.poll(() => isMarked(page)).toBe(false);
  await expect(app.button("Leeren Stundenplan anlegen")).toBeVisible();
});

test("an app left open asks for a new version after an hour, when it is looked at", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await installed(site, page);
  await showsPlan(app);
  await expect(app.button("Einstellungen")).toBeEnabled();
  await lookForUpdate(page);
  // The design counts in `updates.test.ts`: WebKit now and then asks by itself, too.
  const asked = () => site.requests.filter((path) => path === "/sw.js").length;
  const before = asked();
  await comeBackAt(app, "2026-10-21T11:05:00+02:00");
  await expect.poll(asked).toBeGreaterThan(before);
  publish(site);
  await comeBackAt(app, "2026-10-21T12:10:00+02:00");
  await expect(offer(app)).toBeVisible();
});

test("where a part of the version in use is gone, the page loads itself anew as the one that waits", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  site.headers = { "cache-control": "no-store" };
  await installed(site, page);
  await showsPlan(app);
  site.isOtherVersion = true;
  await lookForUpdate(page);
  await expect(offer(app)).toBeVisible();
  site.page = '<script type="module" src="/assets/later.js"></script>';
  const html = await (await fetch(`${baseURL}/`)).text();
  site.isMissing = (path) =>
    path.startsWith("/assets/") && !html.includes(path);
  await page.evaluate(async () => {
    for (const name of await caches.keys())
      if (!(await (await caches.open(name)).match("/")))
        await caches.delete(name);
  });
  await mark(page);
  await app.button(/KW 43/).click();
  await expect
    .poll(() => isMarked(page), { timeout: 10_000, message: "by itself" })
    .toBe(false);
  await showsPlan(app);
  expect(await isWaiting(page)).toBe(false);
});

test.describe("a second tab", () => {
  async function secondTab(site: Site, page: Page, app: App) {
    await installed(site, page);
    await showsPlan(app);
    const other = app.inTab(await page.context().newPage());
    await other.page.goto(site.url);
    await showsPlan(other);
    await expect(other.button("Einstellungen")).toBeEnabled();
    await mark(other.page);
    return other;
  }
  async function update(site: Site, app: App) {
    await app.page.bringToFront();
    await mark(app.page);
    publish(site);
    await lookForUpdate(app.page);
    await expect(offer(app)).toBeVisible();
    await accept(app);
    await expect.poll(() => isMarked(app.page)).toBe(false);
    await showsPlan(app);
  }

  test("goes along where nothing is lost", async ({ app, page, baseURL }) => {
    await using site = await Site.start(baseURL!);
    const other = await secondTab(site, page, app);
    await update(site, app);
    await expect.poll(() => isMarked(other.page)).toBe(false);
    await showsPlan(other);
  });

  test("keeps what is being typed, and offers the new version there", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    const other = await secondTab(site, page, app);
    await other.button("Plan A: Profil wechseln und exportieren").click();
    await other.button("„Plan A“ umbenennen", other.dialog).click();
    const name = other.dialog.getByRole("textbox");
    await name.fill("Drittes Semester");
    await update(site, app);
    await expect(offer(other)).toBeVisible();
    await expect(name).toHaveValue("Drittes Semester");
    await name.press("Enter");
    await expect(
      app.button("Drittes Semester: Profil wechseln und exportieren"),
    ).toBeVisible();
    expect(await isMarked(other.page)).toBe(true);
    await accept(other);
    await expect.poll(() => isMarked(other.page)).toBe(false);
  });

  test("keeps a change that the browser refused to store", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    const other = await secondTab(site, page, app);
    await refuse(other.page, { write: ["*"] });
    await other.button("Profil gegen Änderungen sperren").click();
    await update(site, app);
    await expect(offer(other)).toBeVisible();
    await expect(
      other.button("Profil für Änderungen entsperren"),
    ).toBeVisible();
    expect(await isMarked(other.page)).toBe(true);
  });

  test("that is just starting gets the new version offered, too", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await installed(site, page);
    await showsPlan(app);
    const other = app.inTab(await page.context().newPage());
    // A slow device: the page stands, but has not asked for its worker yet.
    await other.page.addInitScript(() => {
      const { serviceWorker } = navigator;
      const register = serviceWorker.register.bind(serviceWorker);
      serviceWorker.register = async (...given) => {
        await new Promise((go) => addEventListener("slow", go));
        return register(...given);
      };
    });
    await other.page.goto(site.url);
    await showsPlan(other);
    await other.button("Plan A: Profil wechseln und exportieren").click();
    await other.button("„Plan A“ umbenennen", other.dialog).click();
    await update(site, app);
    await other.page.evaluate(() => dispatchEvent(new Event("slow")));
    await expect(offer(other)).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("a version that does not even start", () => {
  test.use({ expectedErrors: /./ });

  const breakKept = (page: Page) =>
    page.evaluate(async () => {
      const script = document.querySelector<HTMLScriptElement>(
        "script[type=module]",
      )!.src;
      const headers = { "content-type": "text/javascript" };
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        if (await cache.match(script))
          await cache.put(
            script,
            new Response("throw new Error()", { headers }),
          );
      }
    });
  const saysSo = (page: Page) =>
    expect(page.getByRole("main")).toContainText("Zeiteisen startet nicht.");

  test("lets the next one in", async ({ page, context, baseURL }) => {
    await using site = await Site.start(baseURL!);
    await installed(site, page);
    await breakKept(page);
    publish(site);
    await lookForUpdate(page);
    await expect.poll(() => isWaiting(page)).toBe(true);
    // While the tab before is open, nothing lets it in by itself.
    const other = await context.newPage();
    await other.goto(site.url);
    await saysSo(other);
    await expect.poll(() => isWaiting(other)).toBe(false);
  });

  test("gives way with the first press to one that comes only now", async ({
    app,
    page,
    context,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await installed(site, page);
    await breakKept(page);
    // A tab of its own: this one has the script in its memory.
    const other = app.inTab(await context.newPage());
    await other.page.goto(site.url);
    await saysSo(other.page);
    site.isOtherVersion = true;
    await lookForUpdate(other.page);
    await expect.poll(() => isWaiting(other.page)).toBe(true);
    await other.button("Neu laden · Reload").click();
    await showsPlan(other);
  });
});
