import { expect, test } from "vitest";
import { base64UrlToBoolArray, boolArrayToBase64Url } from "./bitCodec";
import { groupSchema, isOverlapping, MAX_CATEGORY, parseGroupName } from "./group";

test("parseGroupName", () => {
  expect(parseGroupName("3.2")).toEqual({ category: 3, index: 2 });
  expect(parseGroupName("99.99")).toEqual({ category: 99, index: 99 });
  for (const bad of ["foo", "2.3", "2.0", "0.0", "1.1.1", "1.", " 1.1", "100.1", "50000000.1"]) {
    expect(parseGroupName(bad)).toBeNull();
  }
});

test("groupSchema: a category above MAX_CATEGORY is refused", () => {
  expect(groupSchema.safeParse({ category: MAX_CATEGORY, index: 1 }).success).toBe(true);
  expect(groupSchema.safeParse({ category: MAX_CATEGORY + 1, index: 1 }).success).toBe(false);
  expect(groupSchema.safeParse({ category: 4294967296, index: 1 }).success).toBe(false);
});

test("isOverlapping leaves the input order alone", () => {
  const groups = [
    { category: 3, index: 1 },
    { category: 2, index: 2 },
  ];
  expect(isOverlapping(groups)).toEqual([false, "3.1"]);
  expect(groups[0].category).toBe(3);
  expect(
    isOverlapping([
      { category: 6, index: 2 },
      { category: 3, index: 1 },
    ])[0],
  ).toBe(true);
});

test("bit codec round trips and rejects a wrong length", () => {
  for (const n of [0, 1, 7, 8, 9, 100]) {
    const bits = Array.from({ length: n }, (_, i) => i % 3 === 0);
    expect(base64UrlToBoolArray(boolArrayToBase64Url(bits), n)).toEqual(bits);
  }
  const encoded = boolArrayToBase64Url(Array(20).fill(true));
  expect(() => base64UrlToBoolArray(encoded.slice(0, -2), 20)).toThrow();
  expect(() => base64UrlToBoolArray(encoded, 8)).toThrow();
});

test("groupSchema: category n has the groups 1..n only", () => {
  const accepts = (index: number) => groupSchema.safeParse({ category: 3, index }).success;
  expect([0, 1, 3, 4].map(accepts)).toEqual([false, true, true, false]);
});

test("bits are encoded as unpadded base64url: they travel in a link", () => {
  expect(boolArrayToBase64Url([true, false, true])).toBe("oA");
  expect(boolArrayToBase64Url(Array(24).fill(true))).toBe("____");
  const bits = "1111101111101111".split("").map((bit) => bit === "1");
  expect(boolArrayToBase64Url(bits)).toBe("--8");
});
