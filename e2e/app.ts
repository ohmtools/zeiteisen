import { expect, test as base, type FileChooser, type Locator, type Page } from "@playwright/test";
import { m } from "../generated/paraglide/messages.js";
import { overwriteGetLocale } from "../generated/paraglide/runtime.js";
import { NOW, served, storedEntries, type CatalogFiles, type Stored } from "./data";

overwriteGetLocale(() => "de");

export { expect, m };

type UploadedFile = { name: string; text: string };

export class App {
  readonly page: Page;
  readonly isPhone: boolean;
  readonly grid: Locator;
  readonly dialog: Locator;
  readonly toasts: Locator;
  readonly notes: Locator;

  constructor(page: Page, isPhone: boolean) {
    this.page = page;
    this.isPhone = isPhone;
    this.grid = page.getByRole("main");
    this.dialog = page.getByRole("dialog");
    this.toasts = page.getByRole("region", { name: m.app_toasts() });
    this.notes = page.getByRole("textbox", { name: m.notes_title() });
  }

  /** The app with exactly this in storage */
  async open(stored: Stored = {}, url = "/") {
    const origin = test.info().project.use.baseURL!;
    const localStorage = storedEntries(stored);
    await this.page.context().setStorageState({ cookies: [], origins: [{ origin, localStorage }] });
    await this.page.goto(url);
  }

  button(name: string | RegExp, within: Page | Locator = this.page) {
    return within.getByRole("button", { name, exact: true });
  }

  tab(name: string) {
    return this.page.getByRole("tab", { name, exact: true });
  }

  /** A class in the grid, by the start of what a screen reader says */
  block(start: string) {
    const escaped = start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return this.grid.getByRole("button", { name: new RegExp(`^${escaped}`) });
  }

  /** The phone shows one day, the other sizes the whole week */
  async showDay(day: string) {
    if (this.isPhone) await this.page.getByRole("tab", { name: new RegExp(`^${day}`) }).click();
  }

  async openPanel(name: string) {
    const panel = this.button(name);
    if ((await panel.getAttribute("aria-pressed")) !== "true") await panel.click();
    await expect(this.page.getByRole("heading", { name })).toBeVisible();
  }

  /** On the phone a panel covers the grid */
  async backToGrid() {
    if (this.isPhone) await this.button(m.panel_back()).click();
  }

  /** The app in another tab of the same browser */
  inTab(page: Page) {
    return new App(page, this.isPhone);
  }

  /** With one finger across the grid */
  async swipe(direction: -1 | 1) {
    const { x, y, width, height } = (await this.grid.boundingBox())!;
    const at = (share: number) => ({ x: x + width * (0.5 + direction * share), y: y + height / 2 });
    const touch = await this.page.context().newCDPSession(this.page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", share?: number) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: share === undefined ? [] : [at(share)],
      });
    await send("touchStart", -0.3);
    for (const share of [-0.2, -0.1, 0, 0.1, 0.2, 0.3]) await send("touchMove", share);
    await send("touchEnd");
    await touch.detach();
  }

  /** Where a panel covers the grid it is closed; the wide sidebar stays */
  async leavePanel(language: { locale: "de" | "en" }) {
    const ways = [m.panel_back({}, language), m.panel_close({}, language)];
    for (const way of ways) {
      const button = this.button(way);
      if (await button.isVisible()) return button.click();
    }
  }

  async openSettings(section: string) {
    await this.button(m.tab_settings()).click();
    const sections = this.page.getByRole("navigation", { name: m.tab_settings() });
    await sections.getByRole("button", { name: section }).click();
  }

  async openProfiles(active: string) {
    await this.button(m.profile_menu({ name: active })).click();
    await expect(this.dialog).toBeVisible();
  }

  async undo() {
    await this.button(m.undo(), this.toasts).click();
  }

  async upload(button: Locator, ...files: UploadedFile[]) {
    const [chooser]: [FileChooser, void] = await Promise.all([
      this.page.waitForEvent("filechooser"),
      button.click(),
    ]);
    await chooser.setFiles(
      files.map(({ name, text }) => ({ name, mimeType: "", buffer: Buffer.from(text) })),
    );
  }

  async download(button: Locator): Promise<UploadedFile> {
    const [download] = await Promise.all([this.page.waitForEvent("download"), button.click()]);
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
    return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString("utf8") };
  }
}

export const test = base.extend<{
  catalog: CatalogFiles;
  now: string;
  app: App;
  failOnErrors: void;
}>({
  catalog: [{}, { option: true }],
  now: [NOW, { option: true }],
  app: async ({ page, context, isMobile, catalog, now }, provide) => {
    await context.clock.setFixedTime(now);
    const files = served(catalog);
    await context.route("**/catalog/**", (route) => {
      const { pathname } = new URL(route.request().url());
      const path = decodeURIComponent(pathname).replace(/^.*?\/catalog\//, "");
      return route.fulfill({ json: files[path] });
    });
    await provide(new App(page, isMobile));
  },
  failOnErrors: [
    async ({ context }, provide) => {
      const errors: string[] = [];
      context.on("weberror", (error) => errors.push(error.error().stack ?? String(error.error())));
      context.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await provide();
      expect(errors, "errors in the console").toEqual([]);
    },
    { auto: true },
  ],
});
