/**
 * [format] What a picked file says: UTF-8, or UTF-16 with a mark at its start. Any other is empty, so whoever
 * checks it refuses it.
 */
export function fileText(bytes: ArrayBuffer): string {
  const mark = new Uint8Array(bytes.slice(0, 2)).join(" ");
  const encoding =
    { "255 254": "utf-16le", "254 255": "utf-16be" }[mark] ?? "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return "";
  }
}
