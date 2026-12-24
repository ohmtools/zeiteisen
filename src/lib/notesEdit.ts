import { getLocale, m } from "@/i18n";
import { insertInline, insertLine, insertLink, linkRange, movedRange } from "@/lib/notes";
import { MAX_NOTES_LENGTH } from "@/lib/primitives/storage";

export type Edit = { text: string; caret: number };

// Where the text a popup was opened for stands. `at` null: at the end, for there was
// no caret, or another tab changed the text around it. `notes`: the text the
// positions count in.
export type Target = { at: number | null; replace: number; notes: string };

export type LinkTarget = { from: number; to: number; notes: string } | null;

export function movedTarget(target: Target, notes: string): Target {
  const { at, replace, notes: before } = target;
  if (at === null || before === notes) return target;
  const moved = movedRange(before, notes, { from: at, to: at + replace });
  return { at: moved && moved.from, replace: moved ? replace : 0, notes };
}

export function movedLinkTarget(target: LinkTarget, notes: string): LinkTarget {
  if (!target || target.notes === notes) return target;
  const moved = movedRange(target.notes, notes, target);
  return moved && { ...moved, notes };
}

// In place of the "@" that opened the picker, else on a line of its own at the end.
export function withToken(notes: string, target: Target | null, token: string): Edit {
  if (!target || target.at === null) {
    const line = insertLine(notes, notes.length, "");
    return insertInline(line.text, line.caret, token);
  }
  const replace = notes[target.at] === "@" ? target.replace : 0;
  return insertInline(notes, target.at, token, replace);
}

export function textToLink(notes: string, target: LinkTarget): string {
  if (!target) return "";
  const { from, to } = linkRange(notes, target.from, target.to);
  return notes.slice(from, to);
}

export function withLink(
  notes: string,
  target: LinkTarget,
  label: string,
  url: string,
): Edit | null {
  if (target) return insertLink(notes, target.from, target.to, label, url);
  const line = insertLine(notes, notes.length, "");
  return insertLink(line.text, line.caret, line.caret, label, url);
}

export function withReplaced(notes: string, start: number, length: number, text: string): string {
  return notes.slice(0, start) + text + notes.slice(start + length);
}

export function lineEnd(notes: string, start: number): number {
  const end = notes.indexOf("\n", start);
  return end === -1 ? notes.length : end;
}

const SHOW_COUNT_FROM = MAX_NOTES_LENGTH * 0.9;

export function lengthText(length: number): string | null {
  if (length < SHOW_COUNT_FROM) return null;
  const count = new Intl.NumberFormat(getLocale());
  const max = count.format(MAX_NOTES_LENGTH);
  return length >= MAX_NOTES_LENGTH
    ? m.notes_full({ max })
    : m.notes_count({ count: count.format(length), max });
}
