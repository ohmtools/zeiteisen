import { createEffect, createMemo, createSignal, flush } from "solid-js";

import {
  asksForClass,
  type Edit,
  edited,
  insertLine,
  insertLink,
  MOST,
  offeredWords,
  typedAt,
} from "~/lib/notes/insert";
import {
  changeBetween,
  isQuick,
  joined,
  moved,
  type Range,
} from "~/lib/notes/moves";
import { useApp } from "~/state/app";
import { useLater } from "~/state/later";
import { isCaretIn, showCaret, showCaretAt, sightOf } from "./rows";
import { closePopup } from "~/components/closing";

export type InsertPopup = "notesLink" | "notesClass";

/** WebKit takes a step for undone also if the page has refused it, and nothing tells: "redo" may be enabled anyway. */
const COUNTS_REFUSED = navigator.vendor.startsWith("Apple");

const markedIn = ({
  selectionStart: from,
  selectionEnd: to,
}: HTMLTextAreaElement): Range => ({ from, to });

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
  /** What is marked while the notes are read */
  let markedInView: () => Range | null = () => null;
  const place = () => (isInText() ? markedIn(area) : (kept ?? markedInView()));

  /** The text that `kept` is a place in */
  let known = "";
  createEffect(notes.text, (text) => {
    kept = kept && moved(known, text, kept).popup;
    known = text;
  });

  /** Each number is a text area of its own, which begins with nothing to undo. */
  const [edition, setEdition] = createSignal(1);
  let canUndo = false;
  /**
   * How many steps back were refused while the text had no focus. Where they count as undone all the same, the older
   * ones would write in wrong places.
   */
  let refused = 0;
  let isTaking = false;
  let inNewArea: (() => void) | undefined;

  function isTakenAsEdit(text: string) {
    if (!isInText() || text.length > MOST) return false;
    const change = changeBetween(area.value, text);
    const left = area.value.slice(0, change.from) + area.value.slice(change.to);
    // In the place of all, Chromium's redo loses it.
    if (!left.trim() || !isQuick(change.text, text)) return false;
    isTaking = true;
    area.setSelectionRange(change.from, change.to);
    document.execCommand("insertText", false, change.text);
    isTaking = false;
    return area.value === text;
  }
  /**
   * What was not typed here goes in like typing, too, or into a new text area: after a new `value` the browser's old
   * steps would undo in other places of the text.
   */
  function take(text: string, then: () => void) {
    if (canUndo && !isTakenAsEdit(text)) return renew(then);
    if (!canUndo) area.value = text;
    then();
  }
  function renew(then: () => void) {
    inNewArea = then;
    setEdition((number) => number + 1);
  }

  /** What is marked stays with its words. */
  function stay(text: string) {
    const isIn = isInText();
    const sight = sightOf(area);
    const wasSeen = isCaretIn(area, sight);
    const { from, to } = moved(area.value, text, markedIn(area)).selection;
    return () => {
      if (isIn) focus();
      area.setSelectionRange(from, to);
      area.scrollTop = sight.top;
      if (wasSeen) showCaret(area);
    };
  }
  // While it is read, it stays as it is: only a text area with the focus takes something like typing.
  createEffect(
    () => (edition(), isWriting() ? notes.text() : undefined),
    (text) => {
      const then = inNewArea;
      inNewArea = undefined;
      if (text === undefined) return;
      if (area.value === text) then?.();
      else take(text, then ?? stay(text));
    },
  );

  const focus = () => area.focus({ preventScroll: true });
  const atEnd = () => {
    const { length } = notes.text();
    return { from: length, to: length };
  };
  function begin({ from, to }: Range) {
    // Invisible it takes no focus.
    // Firefox would keep it beside the caret.
    if (!isInText()) getSelection()?.removeAllRanges();
    const { style } = area;
    style.visibility = "visible";
    focus();
    setFocus(isInText());
    if (area.value !== notes.text()) take(notes.text(), focus);
    flush();
    style.visibility = "";
    area.setSelectionRange(from, to);
  }

  /** Without a range at the end of the notes. `y`: where in the window its line was pressed */
  function write(range = atEnd(), y?: number) {
    begin(range);
    if (y === undefined) showCaret(area);
    else showCaretAt(area, y);
  }

  /** Like typing, so that the browser's own keys undo it */
  function put(edit: Edit) {
    begin(edit);
    if (!isInText() || !document.execCommand("insertText", false, edit.text)) {
      notes.change((now) => edited(now, edit));
      flush();
    }
    area.setSelectionRange(edit.caret, edit.caret);
    showCaret(area);
  }

  function openPopup(kind: InsertPopup, at = place()) {
    leadsBack = isInText() || kept !== null;
    kept = at;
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
    edition,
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
    askView(marked: () => Range | null) {
      markedInView = marked;
    },
    closePopup() {
      if (leadsBack) closeInto(focus);
      else open.hide();
    },
    /** The words that a web link takes the place of. A field would drop the breaks between lines. */
    markedWords: () =>
      offeredWords(notes.text(), kept).replace(/\s*\n\s*/g, " "),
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
      ref(element: HTMLTextAreaElement) {
        area = element;
        canUndo = false;
        refused = 0;
      },
      onFocus() {
        setFocus(true);
        if (refused && COUNTS_REFUSED) renew(stay(area.value));
        refused = 0;
      },
      onBlur({ relatedTarget }: FocusEvent) {
        // The window alone has lost it, or a new text area is about to have it.
        if (isInText() || inNewArea) return;
        const isInBar =
          relatedTarget instanceof Element &&
          relatedTarget.closest("[role=toolbar]");
        if (!popup()) kept = isInBar ? markedIn(area) : null;
        setFocus(false);
      },
      /** An undo in a popup's field would go on in the text behind it. */
      onBeforeInput(event: InputEvent) {
        if (isInText()) return;
        event.preventDefault();
        refused += event.inputType === "historyRedo" ? -1 : 1;
      },
      onInput(event: Event & { inputType?: string }) {
        canUndo = true;
        if (isTaking || !isWriting()) return;
        const before = known;
        const after = area.value;
        known = after;
        notes.change((now) =>
          now === before ? after : joined(before, after, now),
        );
        const { from: caret } = markedIn(area);
        if (isInText() && asksForClass(event, before, after, caret))
          openPopup("notesClass", typedAt(after, caret - 1));
        // Not typed: an extension of the browser has set the `value`.
        if (!event.isTrusted) renew(stay(after));
      },
    },
  };
}

export type Writer = ReturnType<typeof createWriter>;
