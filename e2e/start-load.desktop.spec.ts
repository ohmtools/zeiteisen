import { expect, test } from "./app";
import { BEI3, profile } from "./data";

test("`Temporal` is only fetched by a browser that lacks it", async ({
  app,
  page,
}) => {
  const hasTemporal = await page.evaluate(() => "Temporal" in globalThis);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await expect(app.block("PHY SU")).toBeVisible();
  const file = await page
    .locator("script[data-temporal]")
    .getAttribute("data-temporal");
  expect(asked.filter((path) => path === file)).toHaveLength(
    hasTemporal ? 0 : 1,
  );
});
