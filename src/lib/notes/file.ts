import type { Say } from "./say";
import { MOST } from "./insert";

/** From here on the panel says how long the notes are. */
const LONG = 900_000;

export type ReadFile = { text: string } | { refused: "encoding" | "length" };

/** Line ends of Windows and old Macs would put every place behind them one off. */
export const withoutReturns = (text: string) => text.replace(/\r\n?/g, "\n");

/** [format] A text file in UTF-8 */
export function readTextFile(bytes: BufferSource, most = MOST): ReadFile {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { refused: "encoding" };
  }
  if (text.includes("\0")) return { refused: "encoding" };
  text = withoutReturns(text);
  return text.length > most ? { refused: "length" } : { text };
}

/** "900.000 / 1.000.000 Zeichen"; `null` while there is no need */
export function lengthText(
  length: number,
  say: Say["notes"],
  written: (count: number) => string,
) {
  const max = written(MOST);
  if (length < LONG) return null;
  return length < MOST
    ? say("length", { count: written(length), max })
    : say("limitReached", { max });
}
