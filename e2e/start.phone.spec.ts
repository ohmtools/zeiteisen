import { expect, test } from "./app";
import { BEI3, profile } from "./data";
import { Site } from "./start";

test.use({ contextOptions: { reducedMotion: "no-preference" } });

test("groups and notes are pages, “Back” of the browser leaves them and not the app", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await expect(app.block("PHY SU")).toBeVisible();
  await app.openPanel("Gruppen");
  await expect(app.button("2.1")).toBeInViewport({ ratio: 1 });
  await app.button("Kategorie 2 öffnen").tap();
  const category = page.getByRole("heading", { name: "Kategorie 2" });
  await expect(category).toBeVisible();
  await page.goBack();
  await expect(category).toBeHidden();
  await expect(app.button("2.1")).toBeVisible();
  await page.goBack();
  await expect(app.button("2.1")).toBeHidden();

  await app.openPanel("Notizen");
  await expect(app.notes).toBeVisible();
  await page.goBack();
  await expect(app.notes).toBeHidden();
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("the app opens on the day, not on the panel that was open last", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel("Gruppen");
  await expect(app.button("2.1")).toBeInViewport({ ratio: 1 });
  await page.reload();
  await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
  await expect(app.button("Gruppen")).toHaveAttribute("aria-pressed", "false");
});

test("a panel whose code the server holds back does not open long after the press either", async ({
  app,
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await using site = await Site.start(baseURL!);
  const html = await (await fetch(site.url)).text();
  site.hold((path) => path.startsWith("/assets/") && !html.includes(path));
  await site.remember(page.context(), {
    profiles: [profile("Plan A", [BEI3])],
  });
  await page.goto(site.url, { waitUntil: "commit" });
  await app.press(app.button("Notizen"));
  await expect(app.button("Notizen")).toHaveAttribute("aria-pressed", "true");
  // Longer than a popup is waited for
  await expect(app.button("Notizen")).toHaveAttribute("aria-pressed", "false", {
    timeout: 25_000,
  });
  site.release();
  await expect(page.getByRole("region", { name: "Meldungen" })).toBeAttached();
  await expect(app.notes).toHaveCount(0);
});
