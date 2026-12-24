import { expect, m, test } from "./app";
import { BEI3, profile } from "./data";

test("the grid follows the chosen groups, two groups of a subject warn", async ({ app, page }) => {
  const twoGroups = page.getByText(
    m.warn_multi_group({ subjects: "„MA3 (Ue)“ und „PHY (Pr)“", groups: "2.1, 2.2" }),
  );
  const group = (name: string) => app.button(name);
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.showDay("Di");
  await expect(app.block("MA3 Ue")).toHaveCount(2);

  await app.openPanel(m.panel_groups());
  await expect(twoGroups).toBeVisible();
  await expect(group("2.2")).toHaveAttribute("aria-pressed", "true");
  await group("2.2").click();
  await expect(group("2.2")).toHaveAttribute("aria-pressed", "false");
  await expect(twoGroups).toHaveCount(0);
  await group("2.1").click();
  await expect(page.getByText(m.tree_category_empty())).toBeVisible();
  await group("2.2").click();
  await expect(page.getByText(m.tree_category_empty())).toHaveCount(0);

  await app.backToGrid();
  await expect(app.block("MA3 Ue · 2.2")).toBeVisible();
  await expect(app.block("MA3 Ue · 2.1")).toHaveCount(0);
});
