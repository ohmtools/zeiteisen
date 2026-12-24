import { expect, it } from "vitest";
import { m } from "@/i18n";
import { isCatalogMode, ownFileRow, ownFilesText } from "@/lib/dataSettings";

it("only the three modes are one", () => {
  expect(["ignore", "auto", "freeze"].every(isCatalogMode)).toBe(true);
  expect(isCatalogMode("manual")).toBe(false);
});

it("own files are counted from the second one on", () => {
  expect(ownFilesText(0)).toBeNull();
  expect(ownFilesText(1)).toBe(m.data_own_file());
  expect(ownFilesText(2)).toBe(m.data_own_files({ count: 2 }));
});

it("an own file goes back to the catalog's, unless the catalog is ignored", () => {
  const labels = { load: "Load…", back: "Use the catalog's" };
  expect(ownFileRow(false, true, labels)).toEqual({ label: labels.load, disabled: false });
  expect(ownFileRow(true, false, labels)).toEqual({
    label: labels.back,
    note: m.data_own_file(),
    disabled: false,
  });
  expect(ownFileRow(true, true, labels).disabled).toBe(true);
});
