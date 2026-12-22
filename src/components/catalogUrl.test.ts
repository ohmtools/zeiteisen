import { expect, test } from "vitest";
import { catalogUrlOf, THIS_COMPUTER } from "@/components/catalogUrl";
import { loadCatalogUrl, saveCatalogUrl } from "@/lib/primitives/storage";
import serverConfig from "../../static-web-server.toml?raw";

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

test("http only for this computer, the image's CSP blocks it elsewhere", () => {
  expect(catalogUrlOf("http://localhost:5194/kat/")).toBe("http://localhost:5194/kat/");
  expect(catalogUrlOf("http://127.0.0.1/kat/")).toBe("http://127.0.0.1/kat/");
  expect(catalogUrlOf("http://[::1]:5194/kat/")).toBe(null);
  expect(catalogUrlOf("http://plaene.example/")).toBe(null);
  expect(catalogUrlOf("http://localhost.plaene.example/")).toBe(null);
});

test("the image's CSP lets through exactly what the field takes", () => {
  const sources = /; connect-src ([^;]+);/.exec(serverConfig)?.[1].split(" ");
  expect(sources).toEqual(["'self'", "https:", ...THIS_COMPUTER.map((host) => `http://${host}:*`)]);
});

test("an http address stored before stays", () => {
  saveCatalogUrl("http://plaene.example/");
  expect(loadCatalogUrl()).toBe("http://plaene.example/");
});
