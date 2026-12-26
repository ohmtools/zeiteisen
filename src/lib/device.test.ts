import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/** A storage with room for so many signs, keys and texts together */
function storageOf(room: number, texts: Record<string, string>) {
  const sizeOf = (texts: Record<string, string>) =>
    Object.entries(texts).flat().join("").length;
  const methods = {
    getItem: (key: string) => (key in store ? store[key] : null),
    removeItem: (key: string) => void delete store[key],
    setItem(key: string, text: string) {
      if (sizeOf({ ...store, [key]: text }) > room) throw new Error("full");
      store[key] = text;
    },
  };
  const store: Record<string, string> = Object.create(methods);
  return Object.assign(store, texts);
}

const useStorage = (storage: unknown) => vi.stubGlobal("localStorage", storage);

let device: typeof import("./device");
beforeEach(async () => {
  vi.resetModules();
  device = await import("./device");
});
afterEach(() => void vi.unstubAllGlobals());

describe("several texts at once", () => {
  test("fit whenever the old and the new ones do, whatever their order", () => {
    const storage = storageOf(12, { a: "12345", b: "1" });
    useStorage(storage);
    expect(device.storeTogether({ b: "123456789", a: "1" })).toBe(true);
    expect({ ...storage }).toEqual({ a: "1", b: "123456789" });
  });

  test("leave everything as it was if one does not fit", () => {
    const storage = storageOf(12, { a: "12345", b: "1", c: "1" });
    useStorage(storage);
    expect(
      device.storeTogether({ a: null, c: "123", b: "123456789", d: "1" }),
    ).toBe(false);
    expect({ ...storage }).toEqual({ a: "12345", b: "1", c: "1" });
  });
});

test("after it was closed nothing is written, and nobody hears of a failure", () => {
  const storage = storageOf(12, { a: "1" });
  useStorage(storage);
  device.closeStorage(["a"]);
  expect(device.storeText("a", "2")).toBe(true);
  expect(device.storeTogether({ a: null, b: "a text without room" })).toBe(
    true,
  );
  expect({ ...storage }).toEqual({ a: "1" });
});

test("a browser that gives no access has nothing and takes nothing", () => {
  vi.stubGlobal("localStorage", undefined);
  expect(device.readText("a")).toBe(null);
  expect(device.allTexts()).toEqual({});
  expect(device.storeText("a", "1")).toBe(false);
  expect(device.storeTogether({ a: "1" })).toBe(false);
});
