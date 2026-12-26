import { makeResizeObserver } from "@solid-primitives/resize-observer";
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onSettled,
  Show,
} from "solid-js";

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
import { isCaretIn, showCaret, type Sight, sightOf } from "./caret";
import { focusGrid } from "./keys";
import { placeOfPress } from "./pressed";
import { Lines } from "./reading-view";
import type { Writer } from "./writer";

const text = textsOf({ ...notes, ...header });

/** How long the line stands out that somebody was led to, in ms */
const SHOWN_FOR = 1600;

/** Both faces have the same box, type and line breaks: no line moves as one becomes the other. */
const FACE =
  "min-h-0 flex-1 resize-none overflow-y-auto rounded-lg border border-transparent px-2.5 py-2 text-base wrap-break-word whitespace-pre-wrap outline-none md:text-sm short:pointer-coarse:text-base";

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

  // A memo runs before the document changes: the face that goes is still there to be asked.
  const scrolled = createMemo((before: number | undefined) =>
    before === undefined
      ? (isWriting(), 0)
      : ((isWriting() ? view : area)?.scrollTop ?? 0),
  );
  createEffect(
    () => ({ isWriting: isWriting(), top: scrolled() }),
    ({ isWriting, top }) => {
      (isWriting ? area : view).scrollTop = top;
    },
  );

  let sight: Sight | undefined;
  const { observe } = makeResizeObserver(() => {
    if (
      document.activeElement === area &&
      sight?.height &&
      isCaretIn(area, sight)
    )
      showCaret(area);
    sight = sightOf(area);
  });

  const [lit, setLit] = createSignal<number>();
  let timer: ReturnType<typeof setTimeout>;
  onCleanup(() => clearTimeout(timer));
  function show(from: number) {
    props.writer.read();
    const place = startsOf(notes.lines()).indexOf(from);
    const [all, line] = [view, view.children[place]].map((one) =>
      one.getBoundingClientRect(),
    );
    view.scrollTop += line.top - all.top - (all.height - line.height) / 2;
    setLit(place);
    clearTimeout(timer);
    timer = setTimeout(() => setLit(undefined), SHOWN_FOR);
    focusQuietly(view);
  }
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
    const place = placeOfPress(view, notes.lines(), { x, y });
    write({ from: place, to: place });
  }

  function leave(event: KeyboardEvent) {
    // 229: it belongs to the list of an input method.
    if (event.key !== "Escape" || event.isComposing || event.keyCode === 229)
      return;
    // It closes what lies over the notes, and the text goes on.
    if (open.popup()) return;
    // The next one closes the panel.
    event.preventDefault();
    if (currentStep() === "wide") focusGrid();
    else focusQuietly(area.closest<HTMLElement>("[data-cover]")!);
  }

  return (
    <>
      <textarea
        {...shared}
        {...props.writer.area}
        ref={[
          (element) => (area = element),
          (element) => observe(element),
          props.writer.area.ref,
        ]}
        hidden={!isWriting()}
        placeholder={text("placeholder")}
        maxlength={MOST}
        onKeyDown={leave}
        class={FACE}
      />
      <Show when={!isWriting()}>
        <div
          {...shared}
          ref={(element) => {
            view = element;
            // On the element itself: else Safari on iOS sends no click for plain text.
            element.addEventListener("click", press);
          }}
          role="textbox"
          aria-multiline="true"
          tabindex={0}
          onKeyUp={({ key }) => key === "Tab" && write()}
          class={FACE}
        >
          <Lines lit={lit()} />
        </div>
      </Show>
    </>
  );
}
