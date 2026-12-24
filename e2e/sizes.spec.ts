import { expect, m, test } from "./app";
import { BEI3, CATALOG, NOTES, profile } from "./data";

const TOUCH = { isMobile: true, hasTouch: true };
const SIZES = [
  { viewport: { width: 360, height: 740 }, ...TOUCH },
  { viewport: { width: 400, height: 860 }, ...TOUCH },
  { viewport: { width: 844, height: 390 }, ...TOUCH },
  { viewport: { width: 834, height: 1194 }, ...TOUCH },
  { viewport: { width: 1440, height: 900 } },
];
const LANGUAGES = [
  { locale: "de-DE", colorScheme: "light", language: { locale: "de" } },
  { locale: "en-GB", colorScheme: "dark", language: { locale: "en" } },
] as const;

for (const size of SIZES) {
  for (const { locale, colorScheme, language } of LANGUAGES) {
    const { width, height } = size.viewport;
    test.describe(`${width} × ${height}, ${locale}, ${colorScheme}`, () => {
      test.use({
        ...size,
        locale,
        colorScheme,
        catalog: CATALOG,
        contextOptions: { reducedMotion: "no-preference" },
      });

      test("both views, the panels and the settings open and the page never scrolls", async ({
        app,
        page,
      }) => {
        const expectNoScrolling = async () => {
          const { width, height } = await page.evaluate(() => {
            const { scrollWidth, scrollHeight } = document.documentElement;
            return { width: scrollWidth, height: scrollHeight };
          });
          expect({ width, height }).toEqual(size.viewport);
        };
        await app.open({ profiles: [profile("Drittes Semester", [BEI3])], notes: NOTES });
        await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
        await expect(app.button(m.week_next({}, language))).toBeInViewport({ ratio: 1 });
        await expectNoScrolling();

        await app.tab(m.view_general({}, language)).click();
        await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
        await expectNoScrolling();

        await app.openPanel(m.panel_groups({}, language));
        await expect(app.button("2.2")).toBeInViewport({ ratio: 1 });
        await expectNoScrolling();
        await app.leavePanel(language);

        await app.openPanel(m.notes_title({}, language));
        await expect(page.getByRole("checkbox", { name: "Blatt 3" })).toBeInViewport({ ratio: 1 });
        await expectNoScrolling();
        await app.leavePanel(language);

        await app.button(m.tab_settings({}, language)).click();
        await expect(app.button(new RegExp(`^${m.settings_about({}, language)}`))).toBeInViewport({
          ratio: 1,
        });
        await expectNoScrolling();
      });
    });
  }
}
