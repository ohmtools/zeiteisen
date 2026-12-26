import { expect, it } from "vitest";

import { fileText } from "./file-text";

const TEXT = '[{"name":"Übertragung 📎"}]';
const units = [...TEXT].flatMap((sign) =>
  sign.split("").map((unit) => unit.charCodeAt(0)),
);
const little = units.flatMap((unit) => [unit & 255, unit >> 8]);
const big = units.flatMap((unit) => [unit >> 8, unit & 255]);
const utf8 = [...new TextEncoder().encode(TEXT)];

it.each([
  ["UTF-8", utf8, TEXT],
  ["UTF-8 with a mark", [0xef, 0xbb, 0xbf, ...utf8], TEXT],
  ["UTF-16 with a mark", [0xff, 0xfe, ...little], TEXT],
  ["UTF-16 with a mark, the other way round", [0xfe, 0xff, ...big], TEXT],
  ["nothing", [], ""],
])("a file is read: %s", (_, bytes, text) => {
  expect(fileText(Uint8Array.from(bytes).buffer)).toBe(text);
});

it.each([
  ["Windows-1252", [0x22, 0xdc, 0x62, 0x65, 0x72, 0x22]],
  ["one broken letter among good ones", [...utf8, 0xfc]],
  ["cut off within a letter", [0x22, 0xc3]],
  ["UTF-16, cut off within a letter", [0xff, 0xfe, 0x22]],
])("a file with broken letters is empty: %s", (_, bytes) => {
  expect(fileText(Uint8Array.from(bytes).buffer)).toBe("");
});
