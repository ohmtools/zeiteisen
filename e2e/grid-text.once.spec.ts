import { expect, test } from "./app";
import { BEI3, profile } from "./data";
import { hour } from "./grid";

// "Minimum font size" in the settings of Chromium; Firefox has the same.
test.use({
  viewport: { width: 393, height: 852 },
  launchOptions: { args: ["--blink-settings=minimumFontSize=18"] },
});

test("whoever has set a smallest font size sees the hours whole on a phone", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  const ten = hour(app, "10:00");
  await expect(ten).toBeVisible();
  const cutOff = await ten.evaluate((one) => {
    const { left } = one.getBoundingClientRect();
    let edge = 0;
    for (let up = one.parentElement; up; up = up.parentElement)
      if (getComputedStyle(up).overflowX !== "visible")
        edge = Math.max(edge, up.getBoundingClientRect().left);
    return Math.max(0, edge - left);
  });
  expect(cutOff, "px of the first digit that are cut off").toBeLessThan(1);
});
