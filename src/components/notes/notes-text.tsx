import { makeResizeObserver } from "@solid-primitives/resize-observer";
import { debounce } from "@solid-primitives/scheduled";
import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  Show,
  untrack,
} from "solid-js";

import { returnToGrid } from "~/components/grid/focus";
import { MOST } from "~/lib/notes/insert";
import { startsOf } from "~/lib/notes/read";
import { controlAt } from "~/lib/ohmtools/controls";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import { createStep, currentStep } from "~/lib/ohmtools/steps";
import header from "~/lib/texts/header.json";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { copiedText, markedPlaces } from "./copied";
import { isEnter, isEscape } from "./fields";
import { pieceAt, placeOfPress } from "./pressed";
import { createLines, Lines } from "./reading-view";
import {
  isCaretIn,
  putRow,
  rowInView,
  showCaret,
  type Sight,
  sightOf,
  type Written,
  writtenPlace,
} from "./rows";
import type { Writer } from "./writer";

const text = textsOf({ ...notes, ...header });

/** How long the line stands out that somebody was led to, in ms */
const SHOWN_FOR = 1600;

/** Both faces have the same box, type and line breaks: no line moves as one becomes the other. */
const FACE =
  "col-start-1 row-start-1 resize-none overflow-y-auto rounded-lg border border-transparent px-2.5 py-2 text-base wrap-break-word whitespace-pre-wrap outline-none md:text-sm short:pointer-coarse:text-base";

export function NotesText(props: { writer: Writer }) {
  const { open } = useApp();
  const { notes } = useLater();
  const { isWriting, write } = props.writer;
  const step = createStep();
  let area!: HTMLTextAreaElement;
  let view!: HTMLDivElement;

  const shared = {
    get "aria-label"() {
      return text("notes");
    },
    get "aria-keyshortcuts"() {
      return step() === "narrow" ? undefined : "n";
    },
  };

  const { lines, makeAll } = createLines(isWriting);

  /** Where the view stood as writing began: it forgets that, but a memo runs before the document changes. */
  const left = createMemo(() => (isWriting() && view?.scrollTop) || 0);
  createEffect(
    () => ({ isWriting: isWriting(), top: left() }),
    ({ isWriting, top }, before) => {
      if (!before) return;
      awaited = undefined;
      if (isWriting) area.scrollTop = top;
      else {
        view.scrollTop = area.scrollTop;
        const written = writtenPlace(area);
        if (written) keepPlace(written);
      }
    },
  );
  /** The place that was written, as long as its line is not made yet, and where the view stood meanwhile */
  let awaited: (Written & { top: number }) | undefined;
  /** Links take fewer rows here: the same `scrollTop` may be another line. */
  function keepPlace(written: Written) {
    const row = rowInView(view, untrack(lines), written);
    awaited = undefined;
    if (row !== undefined) return putRow(view, row, written.below);
    view.scrollTop = view.scrollHeight;
    awaited = { ...written, top: view.scrollTop };
  }
  createEffect(lines, () => {
    // Whoever has scrolled since stays there.
    if (awaited && view.scrollTop === awaited.top) keepPlace(awaited);
  });

  let sight: Sight | undefined;
  const { observe } = makeResizeObserver(() => {
    if (document.activeElement === area && sight && isCaretIn(area, sight))
      showCaret(area);
    sight = sightOf(area);
  });
  function noteScroll() {
    if (!sight) return;
    const { width, height, top } = sightOf(area);
    const isSame = width === sight.width && height === sight.height;
    // At the end of a larger box the browser itself has scrolled.
    if (isSame || top + height < area.scrollHeight - 1) sight.top = top;
  }

  const [lit, setLit] = createSignal<number>();
  const endLit = debounce(() => setLit(undefined), SHOWN_FOR);
  function show(from: number) {
    props.writer.read();
    makeAll();
    const place = startsOf(lines()).indexOf(from);
    const [all, line] = [view, view.children[place]].map((one) =>
      one.getBoundingClientRect(),
    );
    view.scrollTop += line.top - all.top - (all.height - line.height) / 2;
    setLit(place);
    endLit();
    focusQuietly(view);
  }
  props.writer.askView(() =>
    isWriting() ? null : markedPlaces(view, lines(), getSelection()),
  );
  onSettled(() =>
    notes.answerWith((wish) => {
      if (wish.kind === "write") write();
      else if (wish.kind === "insert") props.writer.put(wish.edit);
      else show(wish.from);
    }),
  );

  /** On anything but a box or a link: it begins to write there. */
  function press({ target, detail, clientX: x, clientY: y }: MouseEvent) {
    if (controlAt(target) !== view) return;
    if (getSelection()?.isCollapsed === false) return;
    if (detail === 0) return write();
    const place = placeOfPress(view, lines(), { x, y });
    write({ from: place, to: place }, y);
  }

  function copy(event: ClipboardEvent) {
    const copied = copiedText(view, lines(), getSelection()!);
    // Nothing is marked in here, though a box may have the focus.
    if (!copied) return;
    event.clipboardData!.setData("text/plain", copied);
    event.preventDefault();
  }

  /** Does what a press on the link does in which the caret stands. */
  function openLink(event: KeyboardEvent) {
    const caret = area.selectionStart;
    const all = notes.lines();
    const starts = startsOf(all);
    const line = starts.findLastIndex((start) => start <= caret);
    const at = caret - starts[line];
    const piece = all[line].pieces.findIndex(
      ({ kind, from, to }) => kind !== "text" && from <= at && at <= to,
    );
    const link = all[line].pieces[piece];
    if (!link) return;
    event.preventDefault();
    if (link.kind === "web")
      return void window.open(link.address, "_blank", "noopener");
    props.writer.read();
    makeAll();
    focusQuietly(view);
    pieceAt(view, { line, piece })?.click();
  }

  function leave(event: KeyboardEvent) {
    if (!isEscape(event)) return;
    // It closes what lies over the notes, and the text goes on.
    if (open.popup()) return;
    // The next one closes the panel.
    event.preventDefault();
    if (currentStep() === "wide") returnToGrid();
    else focusQuietly(area.closest<HTMLElement>("[data-cover]")!);
  }

  return (
    <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
      <div
        {...shared}
        ref={(element) => {
          view = element;
          // On the element itself: else Safari on iOS sends no click for plain text.
          element.addEventListener("click", press);
        }}
        role="textbox"
        aria-multiline="true"
        aria-hidden={isWriting() ? "true" : undefined}
        tabindex={isWriting() ? -1 : 0}
        onKeyUp={({ key }) => key === "Tab" && write()}
        onCopy={copy}
        // `visibility` would be reckoned anew for each line.
        class={[
          FACE,
          {
            "[content-visibility:hidden] not-supports-[content-visibility:hidden]:invisible":
              isWriting(),
          },
        ]}
      >
        <Lines lines={lines()} lit={lit()} />
      </div>
      <Show when={props.writer.edition()} keyed>
        <textarea
          {...shared}
          {...props.writer.area}
          ref={[
            (element) => (area = element),
            (element) => observe(element),
            props.writer.area.ref,
          ]}
          placeholder={text("placeholder")}
          maxlength={MOST}
          aria-keyshortcuts={[
            shared["aria-keyshortcuts"],
            "Control+Enter Meta+Enter",
          ]
            .filter(Boolean)
            .join(" ")}
          onKeyDown={(event) => {
            leave(event);
            if (isEnter(event) && (event.ctrlKey || event.metaKey))
              openLink(event);
          }}
          onScroll={noteScroll}
          // Not `hidden`: Firefox would forget what can be undone. `z-0`: a face without its content lies above the other.
          class={[FACE, "z-0", { invisible: !isWriting() }]}
        />
      </Show>
    </div>
  );
}
