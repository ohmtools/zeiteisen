import {
  type BrowserContext,
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";

import {
  NOW,
  served,
  storedEntries,
  type CatalogFiles,
  type Stored,
} from "./data";

export { expect };

export type TextFile = { name: string; text: string };

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What a user finds on the screen, by the names a screen reader says; the phone has some of it in other places. */
export class App {
  readonly page: Page;
  readonly phone: boolean;
  readonly grid: Locator;
  readonly dialog: Locator;
  readonly toasts: Locator;
  readonly notes: Locator;

  constructor(page: Page, phone: boolean) {
    this.page = page;
    this.phone = phone;
    this.grid = page.getByRole("main");
    this.dialog = page.getByRole("dialog");
    this.toasts = page.getByRole("region", { name: "Meldungen" });
    this.notes = page.getByRole("textbox", { name: "Notizen" });
  }

  /** The app with exactly this in the storage */
  async open(stored: Stored = {}, url = "/") {
    const origin = test.info().project.use.baseURL!;
    const localStorage = storedEntries(stored);
    await this.page
      .context()
      .setStorageState({ cookies: [], origins: [{ origin, localStorage }] });
    await this.page.goto(url);
  }

  /** What the app has stored under a key, as text */
  stored(key: string) {
    return this.page.evaluate((key) => localStorage.getItem(key), key);
  }

  press(target: Locator) {
    return this.phone ? target.tap() : target.click();
  }

  button(name: string | RegExp, within: Page | Locator = this.page) {
    return within.getByRole("button", { name, exact: true });
  }

  tab(name: string | RegExp) {
    return this.page.getByRole("tab", { name, exact: true });
  }

  /** A class in the grid, by the start of what a screen reader says */
  block(start: string) {
    return this.grid.getByRole("button", {
      name: new RegExp(`^${escaped(start)}`),
    });
  }

  /** The phone shows one day, the other sizes the whole week. */
  async showDay(day: "Mo" | "Di" | "Mi" | "Do" | "Fr" | "Sonst.") {
    if (this.phone) await this.tab(new RegExp(`^${day}`)).tap();
  }

  async openPanel(name: "Gruppen" | "Notizen") {
    const button = this.button(name);
    if ((await button.getAttribute("aria-pressed")) !== "true")
      await this.press(button);
    await expect(this.page.getByRole("heading", { name })).toBeVisible();
  }

  /** On the phone a panel covers the grid. */
  async backToGrid() {
    if (this.phone) await this.button("Zurück").tap();
  }

  /** The app in another tab of the same browser */
  inTab(page: Page) {
    return new App(page, this.phone);
  }

  async openSettings(section: string) {
    await this.press(this.button("Einstellungen"));
    await this.press(
      this.page
        .getByRole("navigation", { name: "Einstellungen" })
        .getByRole("button", { name: section }),
    );
  }

  /** Text goes as UTF-8. */
  async upload(
    button: Locator,
    ...files: { name: string; text: string | Buffer }[]
  ) {
    const [chooser] = await Promise.all([
      this.page.waitForEvent("filechooser"),
      this.press(button),
    ]);
    await chooser.setFiles(
      files.map(({ name, text }) => ({
        name,
        mimeType: "",
        buffer: typeof text === "string" ? Buffer.from(text) : text,
      })),
    );
  }

  async download(button: Locator): Promise<TextFile> {
    const [download] = await Promise.all([
      this.page.waitForEvent("download"),
      this.press(button),
    ]);
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream())
      chunks.push(chunk as Buffer);
    return {
      // WebKit on Ubuntu, as on GitHub, writes each space as `_`.
      name: download.suggestedFilename().replace(/_(?!\.)/g, " "),
      text: Buffer.concat(chunks).toString("utf8"),
    };
  }
}

/** What the catalog answers from now on to each path; `undefined`: there is nothing. */
export const answer = (
  context: BrowserContext,
  jsonAt: (path: string) => unknown,
  at = "**/catalog/**",
) =>
  context.route(at, (route) => {
    const { pathname } = new URL(route.request().url());
    const path = decodeURIComponent(pathname).replace(/^.*?\/catalog\//, "");
    const json = jsonAt(path);
    return json === undefined
      ? route.fulfill({ status: 404 })
      : route.fulfill({
          json,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
  });

export const test = base.extend<{
  /** What lies in `catalog/`, by path; the index is made from it. `null`: there is none. */
  catalog: CatalogFiles | null;
  now: string;
  app: App;
  expectedErrors: RegExp;
  failOnErrors: void;
}>({
  catalog: [{}, { option: true }],
  now: [NOW, { option: true }],
  app: async ({ page, context, hasTouch, catalog, now }, provide) => {
    await context.clock.setFixedTime(now);
    const files = catalog && served(catalog);
    await answer(context, (path) => files?.[path]);
    await provide(new App(page, hasTouch));
  },
  // WebKit does not know this part of the viewport yet
  expectedErrors: [/interactive-widget/, { option: true }],
  failOnErrors: [
    async ({ context, expectedErrors }, provide) => {
      const errors: string[] = [];
      context.on("weberror", (error) => {
        const message = String(error.error());
        if (!expectedErrors.test(message)) errors.push(message);
      });
      context.on("console", (message) => {
        const text = message.text();
        const isSolids =
          message.type() === "warning" && /^\[[A-Z_]+\]/.test(text);
        if (message.type() === "error" ? !expectedErrors.test(text) : isSolids)
          errors.push(text);
      });
      await provide();
      expect(errors, "errors in the console").toEqual([]);
    },
    { auto: true },
  ],
});

/** For tests of what is there, not of how it comes */
export const WITHOUT_MOTION = {
  contextOptions: { reducedMotion: "reduce" },
} as const;
