import { createEffect, createMemo, createSignal, flush } from "solid-js";

import {
  asksForClass,
  type Edit,
  insertLine,
  insertLink,
  offeredWords,
  typedAt,
} from "~/lib/notes/insert";
import { moved, type Range } from "~/lib/notes/moves";
import { useApp } from "~/state/app";
import { useLater } from "~/state/later";
import { isCaretIn, markedIn, showCaret, sightOf } from "./caret";
import { closePopup } from "~/components/closing";

export type InsertPopup = "notesLink" | "notesClass";

/** What the text area and the bar share: who has the caret, and where an insert goes to */
export function createWriter() {
  const { open } = useApp();
  const { notes } = useLater();
  let area!: HTMLTextAreaElement;

  const [hasFocus, setFocus] = createSignal(false);
  const popup = createMemo<InsertPopup | undefined>(() => {
    const kind = open.popup()?.kind;
    return kind === "notesLink" || kind === "notesClass" ? kind : undefined;
  });
  const isWriting = createMemo(
    () => hasFocus() || popup() !== undefined || notes.text() === "",
  );

  const isInText = () => document.activeElement === area;
  /** Where an insert goes while the bar or a popup has the focus; `null`: to the end */
  let kept: Range | null = null;
  createEffect(popup, (kind) => {
    if (!kind) kept = null;
  });
  /** The popup was opened out of the text, and closes into it. */
  let leadsBack = false;
  const place = () => (isInText() ? markedIn(area) : kept);

  // Another tab, or links that follow a class: what is marked stays with its words.
  createEffect(notes.text, (text) => {
    const before = area.value;
    if (before === text) return;
    kept = kept && moved(before, text, kept).popup;
    if (area.hidden) {
      area.value = text;
      return;
    }
    const sight = sightOf(area);
    const wasSeen = isCaretIn(area, sight);
    const { from, to } = moved(before, text, markedIn(area)).selection;
    area.value = text;
    area.setSelectionRange(from, to);
    area.scrollTop = sight.top;
    if (wasSeen) showCaret(area);
  });

  const atEnd = () => ({ from: area.value.length, to: area.value.length });
  /** Without a range at the end of the notes */
  function write({ from, to }: Range = atEnd()) {
    // Hidden it takes no focus.
    setFocus(true);
    flush();
    area.focus({ preventScroll: true });
    area.setSelectionRange(from, to);
    if (!isInText()) setFocus(false);
  }

  /** Like typing, so that the browser's own keys undo it */
  function put(edit: Edit) {
    write(edit);
    if (!document.execCommand("insertText", false, edit.text)) {
      area.setRangeText(edit.text, edit.from, edit.to, "end");
      notes.change(() => area.value);
    }
    area.setSelectionRange(edit.caret, edit.caret);
    showCaret(area);
  }

  function openPopup(kind: InsertPopup, at = place()) {
    kept = at;
    leadsBack = at !== null;
    open.show({ kind });
  }
  function closeInto(then: () => void) {
    // Without it the text would be shown for reading in between.
    setFocus(true);
    closePopup(open, then);
  }

  return {
    popup,
    isWriting,
    write,
    /** Shows the text for reading, whatever was open. */
    read() {
      if (popup()) open.hide();
      area.blur();
      setFocus(false);
      flush();
    },
    put,
    startLine(kind: "task" | "heading") {
      const edit = insertLine(notes.text(), kind, place());
      if (notes.isFitting(edit)) put(edit);
    },
    openPopup,
    closePopup() {
      if (leadsBack) closeInto(() => area.focus({ preventScroll: true }));
      else open.hide();
    },
    /** The words that a web link takes the place of */
    markedWords: () => offeredWords(notes.text(), kept),
    /** Closes the popup, unless there is no room for the link. */
    insert(link: string) {
      const edit = insertLink(notes.text(), link, kept);
      if (!notes.isFitting(edit)) return;
      closeInto(() => put(edit));
    },
    /** The focus has left the bar. */
    forgetPlace() {
      if (!popup()) kept = null;
    },

    area: {
      ref: (element: HTMLTextAreaElement) => void (area = element),
      onFocus: () => void setFocus(true),
      onBlur({ relatedTarget }: FocusEvent) {
        // The window alone has lost it.
        if (isInText()) return;
        const isInBar =
          relatedTarget instanceof Element &&
          relatedTarget.closest("[role=toolbar]");
        if (!popup()) kept = isInBar ? markedIn(area) : null;
        setFocus(false);
      },
      /** An undo in a popup's field would go on in the text behind it. */
      onBeforeInput(event: InputEvent) {
        if (!isInText()) event.preventDefault();
      },
      onInput(event: InputEvent) {
        const before = notes.text();
        const after = area.value;
        notes.change(() => after);
        const { from: caret } = markedIn(area);
        if (isInText() && asksForClass(event, before, after, caret))
          openPopup("notesClass", typedAt(after, caret - 1));
      },
    },
  };
}

export type Writer = ReturnType<typeof createWriter>;
