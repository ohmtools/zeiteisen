import { expect, test } from "vitest";
import { catalogUrlOf } from "@/components/catalogUrl";
import { loadCatalogUrl, saveCatalogUrl } from "@/lib/primitives/storage";

test("an address typed with one slash is written out, storage would drop it as typed", () => {
  saveCatalogUrl("https:/example.org/catalog/");
  expect(loadCatalogUrl()).toBe(null);
  const url = catalogUrlOf("https:/example.org/catalog/");
  saveCatalogUrl(url);
  expect(url).toBe("https://example.org/catalog/");
  expect(loadCatalogUrl()).toBe(url);
});

test("only http(s) addresses are a catalog's", () => {
  expect(catalogUrlOf("ftp://example.org/catalog/")).toBe(null);
  expect(catalogUrlOf("example.org/catalog/")).toBe(null);
});
