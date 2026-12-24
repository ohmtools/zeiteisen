import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import {
  ArrowRightLeft,
  AtSign,
  CircleAlert,
  CircleSlash,
  Download,
  Heading,
  Layers,
  Link,
  Link2,
  Repeat,
  SquareCheck,
  Type,
  Unlink,
  Upload,
} from "lucide-react";
import { parseISO } from "date-fns";
import { cn } from "cn";
import { getLocale, m } from "@/i18n";
import { brokenField, problemId } from "@/components/brokenField";
import { MentionPicker } from "@/components/MentionPicker";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useStorageSync } from "@/hooks/useStorageSync";
import { dayStamp, downloadText } from "@/lib/download";
import { catchLostFocus, popupOver } from "@/lib/focus";
import { kindClass } from "@/lib/kinds";
import {
  EMPTY_PICKER,
  isEvery,
  isPast,
  lastDay,
  mentionResolver,
  namesClass,
  mentionsIn,
  mentionLabel,
  isOne,
  partsFor,
  plainText,
  type MentionTarget,
} from "@/lib/mentions";
import { groupName } from "@/lib/primitives/group";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import {
  changedRange,
  insertInline,
  insertLine,
  insertLink,
  linkHref,
  linkRange,
  movedRange,
  movedSelection,
  notesFromFile,
  notesLines,
  toggleTask,
  typesMention,
  type NotesPiece,
} from "@/lib/notes";
import { reducedMotion } from "@/lib/ohmtools/motion";
import { currentStep, useStep } from "@/lib/ohmtools/steps";
import { toast } from "@/lib/ohmtools/toast";
import type { SemesterDates } from "@/lib/primitives/meta";
import { formatTime } from "@/lib/primitives/subject";
import { loadNotes, MAX_NOTES_LENGTH, NOTES_KEY } from "@/lib/primitives/storage";
import type { Timetable } from "@/lib/primitives/timetable";
import type { Entry } from "@/lib/layout";
import { dayDateLabel, shortDate } from "@/lib/subjects";

const SHOW_COUNT_FROM = MAX_NOTES_LENGTH * 0.9;

// The text area's box and type: switching between the two moves no line, so a
// heading is bold only. No underline on either, focused or not (user decision).
const VIEW =
  "relative min-h-0 flex-1 cursor-text overflow-y-auto rounded-lg border border-transparent px-2.5 py-2 text-base whitespace-pre-wrap wrap-break-word outline-none md:text-sm short:pointer-coarse:text-base";

export type NotesHandle = {
  edit: (at?: number) => void;
};

// `at` null: at the end, for there was no caret, or another tab changed the text
// around it. `notes`: the text the positions count in.
type Target = { at: number | null; replace: number; notes: string };

type LinkTarget = { from: number; to: number; notes: string } | null;

type LinkFields = { text: string; url: string; checked: boolean };

type Caret = { from?: number; at: number; scrollTop: number | null };

type Shown = {
  fontSize: string;
  lineHeight: string;
  width: number;
  height: number;
  scrollTop: number;
};

export function NotesSection({
  ref,
  notes,
  onChange,
  onLeave,
  timetables,
  profiles,
  activeName,
  dates,
  today,
  onJump,
  onShowGroup,
  onSelectProfile,
  reveal,
}: {
  ref?: React.Ref<NotesHandle>;
  notes: string;
  onChange: (notes: string) => void;
  onLeave: () => void;
  timetables: readonly Timetable[];
  profiles: readonly Profile[];
  activeName: ProfileName;
  dates: SemesterDates | null;
  today: Date;
  onJump: (mention: MentionTarget) => void;
  onShowGroup: (entry: Entry) => void;
  onSelectProfile: (profile: ProfileName) => void;
  reveal: { start: number } | null;
}) {
  const narrow = useStep() === "narrow";
  const [editing, setEditing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const pending = useRef<Caret | null>(null);
  const scrolledTo = useRef(0);
  const [picking, setPicking] = useState<Target | null>(null);
  const [linking, setLinking] = useState<{ target: LinkTarget; label: string } | null>(null);
  // Step by step: over several changes at once the place would be lost.
  if (picking && picking.at !== null && picking.notes !== notes) {
    const range = { from: picking.at, to: picking.at + picking.replace };
    const moved = movedRange(picking.notes, notes, range);
    setPicking({
      at: moved && moved.from,
      replace: moved ? picking.replace : 0,
      notes,
    });
  }
  if (linking?.target && linking.target.notes !== notes) {
    const moved = movedRange(linking.target.notes, notes, linking.target);
    setLinking({ ...linking, target: moved && { ...moved, notes } });
  }
  // Only the view has the line to scroll to, and the text area's own blur leaves it too late.
  const [revealed, setRevealed] = useState(reveal);
  if (revealed !== reveal) {
    setRevealed(reveal);
    if (reveal) setEditing(false);
  }
  // The text area stays while a popup is open at its caret: a new one could take back
  // with Ctrl+Z neither the insert nor what was typed before.
  const inserting = (picking?.at ?? linking?.target ?? null) !== null;
  const showTextarea = editing || inserting || notes === "";
  useLayoutEffect(() => {
    if (showTextarea) return;
    const restore = () => {
      if (viewRef.current) viewRef.current.scrollTop = scrolledTo.current;
    };
    restore();
    // On phones Chromium scrolls to the first line after this.
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [showTextarea]);
  // Here, not in the popups, which a turned phone builds anew.
  const [picker, setPicker] = useState(EMPTY_PICKER);
  const [link, setLink] = useState<LinkFields>({ text: "", url: "", checked: false });
  const [linkKey, setLinkKey] = useState(0);
  const keyboard = useKeyboardInset(narrow && editing);
  const lines = notesLines(notes);
  const mentions = mentionsIn(lines);
  const resolver = useMemo(
    () => mentionResolver(profiles, activeName, dates, today),
    [profiles, activeName, dates, today],
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    const caret = pending.current;
    if (!textarea || !caret) return;
    pending.current = null;
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(caret.from ?? caret.at, caret.at);
    textarea.scrollTop = caret.scrollTop ?? textarea.scrollHeight;
    if (caret.scrollTop !== null) revealCaret(textarea);
  });

  // Read as the other tab writes: with the new text the browser puts the caret at the end.
  const overwritten = useRef<{ from: number; to: number; notes: string; seen: boolean } | null>(
    null,
  );
  useStorageSync([NOTES_KEY], () => {
    const textarea = textareaRef.current;
    if (!textarea || document.activeElement !== textarea) return;
    // Not `notes`: the next change may come before this has rendered for the last one.
    const { selectionStart: from, selectionEnd: to, value } = textarea;
    overwritten.current =
      loadNotes() === value
        ? null
        : { from, to, notes: value, seen: caretInSight(textarea, shownIn(textarea)) };
  });
  useLayoutEffect(() => {
    const before = overwritten.current;
    const textarea = textareaRef.current;
    overwritten.current = null;
    if (!before || !textarea) return;
    const { from, to } = movedSelection(before.notes, notes, before);
    textarea.setSelectionRange(from, to);
    if (before.seen) revealCaret(textarea);
  }, [notes]);

  useEffect(() => {
    if (!reveal) return;
    const frame = requestAnimationFrame(() => {
      viewRef.current
        ?.querySelector(`[data-line="${reveal.start}"]`)
        ?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
      // The view itself would start editing.
      const root = rootRef.current;
      if (!root?.contains(document.activeElement)) root?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  const keepCaretInSight = useEffectEvent((textarea: HTMLTextAreaElement, before: Shown) => {
    if (editing && caretInSight(textarea, before)) revealCaret(textarea);
  });
  // The keyboard and a turn of the device leave the text area another size.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    let shown = shownIn(textarea);
    const observer = new ResizeObserver(() => {
      if (textarea.clientHeight === 0) return;
      keepCaretInSight(textarea, shown);
      shown = shownIn(textarea);
    });
    observer.observe(textarea);
    const onScroll = () => {
      const now = shownIn(textarea);
      // Else the new size scrolled it, before the observer was told.
      if (now.width === shown.width && now.height === shown.height) shown = now;
    };
    textarea.addEventListener("scroll", onScroll);
    return () => {
      observer.disconnect();
      textarea.removeEventListener("scroll", onScroll);
    };
  }, [showTextarea]);

  // The browser keeps one undo list for the whole page: a popup's field would
  // go on into the notes behind it.
  const popupOpen = picking !== null || linking !== null;
  useEffect(() => {
    if (!popupOpen) return;
    const keepNotes = (event: InputEvent) => {
      if (event.target !== textareaRef.current || document.activeElement === event.target) return;
      if (event.inputType.startsWith("history")) event.preventDefault();
    };
    document.addEventListener("beforeinput", keepNotes, true);
    return () => document.removeEventListener("beforeinput", keepNotes, true);
  }, [popupOpen]);

  const startEditing = (at: number, scrollTop: number | null) => {
    pending.current = { at, scrollTop };
    setEditing(true);
    // Already on screen: no render follows to run the effect.
    const textarea = textareaRef.current;
    if (textarea) {
      pending.current = null;
      textarea.focus();
      textarea.setSelectionRange(at, at);
      if (scrollTop === null) textarea.scrollTop = textarea.scrollHeight;
    }
  };

  const stopEditing = () => {
    if (document.activeElement !== textareaRef.current) setEditing(false);
  };

  useImperativeHandle(ref, () => ({ edit: (at) => startEditing(at ?? notes.length, null) }));

  const caret = () => {
    const textarea = textareaRef.current;
    return textarea && document.activeElement === textarea ? textarea.selectionStart : null;
  };
  const apply = ({ text, caret }: { text: string; caret: number }) => {
    if (text.length > MAX_NOTES_LENGTH) {
      toast.error(
        m.notes_full({ max: new Intl.NumberFormat(getLocale()).format(MAX_NOTES_LENGTH) }),
      );
      return;
    }
    const scrolled = textareaRef.current?.scrollTop ?? scrolledTo.current;
    flushSync(() => setEditing(true));
    pending.current = { at: caret, scrollTop: caret >= text.length - 1 ? null : scrolled };
    const textarea = textareaRef.current;
    if (!textarea || !typeOver(textarea, text)) onChange(text);
  };
  const pick = (token: string) => {
    const target = picking;
    setPicking(null);
    if (!target || target.at === null) {
      const line = insertLine(notes, notes.length, "");
      apply(insertInline(line.text, line.caret, token));
      return;
    }
    const replace = target.replace > 0 && notes[target.at] === "@" ? target.replace : 0;
    apply(insertInline(notes, target.at, token, replace));
  };
  // It stayed up on phones, and the drawer filled what it left, its search field out
  // of sight (user report). So no field of the popups takes the focus there.
  const dropKeyboard = () => {
    if (narrow) textareaRef.current?.blur();
  };
  // The search goes into the picker's own field, never into the note: a typed "@"
  // waits there for the finished link.
  const openPicker = (target: Target) => {
    setPicking(target);
    setPicker(EMPTY_PICKER);
    dropKeyboard();
  };
  const openLink = () => {
    const textarea = textareaRef.current;
    const focused = textarea !== null && document.activeElement === textarea;
    const target = focused
      ? { from: textarea.selectionStart, to: textarea.selectionEnd, notes }
      : null;
    const range = target && linkRange(notes, target.from, target.to);
    const label = range ? notes.slice(range.from, range.to) : "";
    setLinking({ target, label });
    setLink({ text: label, url: "", checked: false });
    setLinkKey((key) => key + 1);
    dropKeyboard();
  };
  const insertNamedLink = (label: string, url: string) => {
    const target = linking?.target ?? null;
    const line = target ? null : insertLine(notes, notes.length, "");
    const result = line
      ? insertLink(line.text, line.caret, line.caret, label, url)
      : insertLink(notes, target!.from, target!.to, label, url);
    if (!result) return;
    setLinking(null);
    apply(result);
  };
  const cancelLink = () => {
    const target = linking?.target ?? null;
    setLinking(null);
    if (target) {
      pending.current = { from: target.from, at: target.to, scrollTop: scrolledTo.current };
      setEditing(true);
    }
  };

  const cancelPicking = () => {
    const target = picking;
    setPicking(null);
    if (target && target.at !== null) {
      pending.current = { at: target.at + target.replace, scrollTop: scrolledTo.current };
      setEditing(true);
    }
  };

  const onViewClick = (event: React.MouseEvent<HTMLDivElement>) => {
    // Clicks in a chip's popup bubble here through its portal.
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    if (event.target instanceof Element && event.target.closest("a, button, [role=checkbox]"))
      return;
    // Marked to be copied.
    if (window.getSelection()?.isCollapsed === false) return;
    const at = caretAt(event.clientX, event.clientY) ?? notes.length;
    startEditing(at, event.currentTarget.scrollTop);
  };

  // By Tab only: a mouse press focuses the view too, but its click places the
  // caret. What lies in the view is out of the Tab order, it would vanish under it.
  const onViewFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && event.currentTarget.matches(":focus-visible"))
      startEditing(notes.length, null);
  };

  const count = new Intl.NumberFormat(getLocale());
  const limit = notes.length >= SHOW_COUNT_FROM && (
    <span className="text-sm text-muted-foreground">
      {notes.length >= MAX_NOTES_LENGTH
        ? m.notes_full({ max: count.format(MAX_NOTES_LENGTH) })
        : m.notes_count({
            count: count.format(notes.length),
            max: count.format(MAX_NOTES_LENGTH),
          })}
    </span>
  );

  const links: Links = {
    resolver,
    today,
    onJump,
    onShowGroup,
    onSelectProfile,
    onReplace: (start, length, text) =>
      onChange(notes.slice(0, start) + text + notes.slice(start + length)),
    refocus: (start) =>
      catchLostFocus(
        () => rootRef.current,
        () => viewRef.current?.querySelector<HTMLElement>(`button[data-start="${start}"]`) ?? null,
      ),
  };

  // The text area keeps the focus and its caret.
  const keepFocus = (event: React.MouseEvent) => event.preventDefault();
  // The label under the icon: beside it the German ones overran sidebar and sheet.
  const barButton = "h-11 min-w-0 flex-1 flex-col gap-0.5 px-1 text-xs";
  // Right above the text (user decision, 2026-10-26), on phones at the bottom within
  // thumb reach, there right above the keyboard, which covered it (user report).
  const bar = (
    <div
      role="toolbar"
      aria-label={m.notes_insert()}
      className={cn(
        "flex shrink-0 gap-1",
        narrow ? "order-last -mx-4 border-t px-3 pt-2" : "-mx-2",
      )}
      style={
        keyboard > 0
          ? {
              marginBottom: `calc(${keyboard}px + 0.5rem - max(1rem, env(safe-area-inset-bottom)))`,
            }
          : undefined
      }
    >
      <Button
        variant="ghost"
        className={barButton}
        onMouseDown={keepFocus}
        onClick={() => apply(insertLine(notes, caret() ?? notes.length, "- [ ] "))}
      >
        <SquareCheck />
        {m.notes_insert_task()}
      </Button>
      <Button
        variant="ghost"
        className={barButton}
        onMouseDown={keepFocus}
        onClick={() => apply(insertLine(notes, caret() ?? notes.length, "# "))}
      >
        <Heading />
        {m.notes_insert_heading()}
      </Button>
      <LinkPopover
        trigger={
          <Button variant="ghost" className={barButton} onMouseDown={keepFocus}>
            <Link />
            {m.notes_insert_link()}
          </Button>
        }
        open={linking !== null}
        onOpenChange={(open) => (open ? openLink() : cancelLink())}
        formKey={linkKey}
        label={linking?.label ?? ""}
        fields={link}
        onFields={setLink}
        onInsert={insertNamedLink}
      />
      <MentionPicker
        trigger={
          <Button variant="ghost" className={barButton} onMouseDown={keepFocus}>
            <AtSign />
            {m.notes_insert_mention()}
          </Button>
        }
        open={picking !== null}
        onOpenChange={(open) => {
          if (open) openPicker({ at: caret(), replace: 0, notes });
          else cancelPicking();
        }}
        timetables={timetables}
        dates={dates}
        today={today}
        mentions={mentions}
        state={picker}
        onState={setPicker}
        onPick={pick}
      />
    </div>
  );

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col gap-4 outline-none compact:pb-2"
    >
      {/* No help on the syntax (user decision, 2026-10-26): the bar shows what there is. */}
      <p className="text-xs text-muted-foreground">{m.notes_text()}</p>
      {limit}
      {bar}
      {showTextarea ? (
        <Textarea
          ref={textareaRef}
          aria-label={m.notes_title()}
          aria-keyshortcuts="n"
          placeholder={m.notes_placeholder()}
          maxLength={MAX_NOTES_LENGTH}
          value={notes}
          onChange={(event) => {
            const value = event.target.value;
            const at = event.target.selectionStart - 1;
            overwritten.current = null;
            onChange(value);
            if (typesMention(notes, value, at, event.nativeEvent as InputEvent))
              openPicker({ at, replace: 1, notes: value });
          }}
          onFocus={() => setEditing(true)}
          onBlur={(event) => {
            // Only the window lost the focus: typing goes on when it is back.
            if (document.activeElement === event.currentTarget) return;
            // Turned: the sidebar is hidden before the text area moves to the next step.
            if (event.currentTarget.offsetParent === null) return;
            scrolledTo.current = event.currentTarget.scrollTop;
            // Gone before the focus has arrived elsewhere, the sheet would call it back.
            if (event.relatedTarget) setTimeout(stopEditing);
            else stopEditing();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            // The sheet's own Escape heeds no `preventDefault`.
            event.stopPropagation();
            event.currentTarget.blur();
            const root = rootRef.current;
            // Beside the grid only: a sheet would close, a page keeps it inert.
            if (currentStep() === "wide") onLeave();
            else if (root) (popupOver(root) ?? root).focus({ preventScroll: true });
          }}
          // The same space left, right and below (user request): no negative margin.
          className="min-h-0 flex-1 resize-none field-sizing-fixed"
        />
      ) : (
        <div
          ref={viewRef}
          role="textbox"
          aria-multiline="true"
          aria-label={m.notes_title()}
          aria-keyshortcuts="n"
          tabIndex={0}
          className={VIEW}
          onFocus={onViewFocus}
          onClick={onViewClick}
        >
          {lines.map(({ start, task, heading, indent, pieces }) => (
            <div
              key={start}
              data-start={start}
              data-end={lineEnd(notes, start)}
              data-line={start}
              className={cn(
                "-mx-1 rounded-sm px-1 transition-colors duration-500",
                task && "flex items-start gap-2",
                heading && "font-semibold",
                reveal?.start === start && "bg-accent",
              )}
            >
              {task ? (
                <>
                  {indent && <span data-start={start}>{indent}</span>}
                  <Checkbox
                    tabIndex={-1}
                    className="my-1 md:my-0.5"
                    checked={task.done}
                    aria-label={m.notes_task({ text: plainText(pieces) })}
                    onCheckedChange={() => onChange(toggleTask(notes, task.at))}
                  />
                  <span
                    className={cn("min-w-0", task.done && "text-muted-foreground line-through")}
                  >
                    <Pieces pieces={pieces} links={links} />
                  </span>
                </>
              ) : pieces.length > 0 ? (
                <Pieces pieces={pieces} links={links} />
              ) : (
                <br />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// A popover like the Termin picker, not a dialog (user request, 2026-10-26).
function LinkPopover({
  trigger,
  open,
  onOpenChange,
  formKey,
  label,
  fields,
  onFields,
  onInsert,
}: {
  trigger: ReactElement<Record<string, unknown>>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formKey: number;
  label: string;
  fields: LinkFields;
  onFields: (fields: LinkFields) => void;
  onInsert: (label: string, url: string) => void;
}) {
  return (
    <Popup
      kind="popover"
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={m.notes_link_title()}
      titleHidden
      align="start"
      className="gap-3 compact:w-80"
    >
      {/* The form alone is keyed per opening: a popup that mounts open never slides in. */}
      <LinkForm
        key={formKey}
        label={label}
        fields={fields}
        onFields={onFields}
        onInsert={onInsert}
      />
    </Popup>
  );
}

function LinkForm({
  label,
  fields,
  onFields,
  onInsert,
}: {
  label: string;
  fields: LinkFields;
  onFields: (fields: LinkFields) => void;
  onInsert: (label: string, url: string) => void;
}) {
  const narrow = useStep() === "narrow";
  const id = useId();
  const { text, url, checked } = fields;
  const urlRef = useRef<HTMLInputElement>(null);
  const valid = linkHref(url) !== null;
  const insert = () => {
    if (valid) onInsert(text, url);
    else onFields({ ...fields, checked: true });
  };

  return (
    <>
      <Field>
        <FieldLabel htmlFor={`${id}-text`}>{m.notes_link_text()}</FieldLabel>
        <Input
          id={`${id}-text`}
          autoFocus={!narrow && label === "" && url === ""}
          value={text}
          enterKeyHint="next"
          className={cn(narrow && "h-11")}
          onChange={(event) => onFields({ ...fields, text: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            urlRef.current?.focus();
          }}
        />
        <FieldDescription>{m.notes_link_text_hint()}</FieldDescription>
      </Field>
      <Field data-invalid={checked && !valid}>
        <FieldLabel htmlFor={`${id}-url`}>{m.notes_link_url()}</FieldLabel>
        <Input
          ref={urlRef}
          id={`${id}-url`}
          autoFocus={!narrow && (label !== "" || url !== "")}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="https://…"
          {...brokenField(`${id}-url`, checked && !valid)}
          // Without it the browser calls an address without "https://" invalid.
          aria-invalid={checked && !valid}
          className={cn("font-mono", narrow && "h-11")}
          value={url}
          onChange={(event) => onFields({ ...fields, url: event.target.value })}
          onBlur={() => onFields({ ...fields, checked: url.trim() !== "" })}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            insert();
          }}
        />
        {checked && !valid && (
          <FieldError id={problemId(`${id}-url`)}>{m.notes_link_invalid()}</FieldError>
        )}
      </Field>
      <Button
        disabled={checked && !valid}
        className={cn("compact:self-end", narrow && "h-11")}
        onClick={insert}
      >
        {m.notes_link_insert()}
      </Button>
    </>
  );
}

export function NotesActions({
  notes,
  now,
  onChange,
}: {
  notes: string;
  now: () => string;
  onChange: (notes: string) => void;
}) {
  const uploadInput = useRef<HTMLInputElement>(null);
  const count = new Intl.NumberFormat(getLocale());

  const downloadNotes = () =>
    downloadText(
      m.notes_file_name({ date: dayStamp(new Date()) }),
      notes,
      "text/plain;charset=utf-8",
    );

  const onUpload = async (file: File) => {
    let bytes: ArrayBuffer;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      // Moved or deleted since it was picked.
      toast.error(`${file.name}: ${m.upload_error_json()}`);
      return;
    }
    const read = notesFromFile(bytes, MAX_NOTES_LENGTH);
    if ("error" in read) {
      toast.error(
        `${file.name}: ${
          read.error === "length"
            ? m.notes_upload_error_length({ max: count.format(MAX_NOTES_LENGTH) })
            : m.notes_upload_error_encoding()
        }`,
      );
    } else if (notes === "" || notes === read.text) {
      onChange(read.text);
    } else {
      const old = notes;
      onChange(read.text);
      toast.success(m.toast_notes_replaced({ file: file.name }), {
        duration: 8000,
        action: {
          label: m.undo(),
          onClick: () => {
            if (now() === read.text) onChange(old);
            else toast.error(m.toast_undo_refused());
          },
        },
      });
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={m.notes_upload()}
        title={m.notes_upload()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => uploadInput.current?.click()}
      >
        <Upload />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={m.notes_download()}
        title={m.notes_download()}
        disabled={notes === ""}
        onMouseDown={(event) => event.preventDefault()}
        onClick={downloadNotes}
      >
        <Download />
      </Button>
      <input
        ref={uploadInput}
        type="file"
        accept=".txt,text/plain"
        className="hidden"
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) void onUpload(file);
        }}
      />
    </>
  );
}

type Links = {
  resolver: ReturnType<typeof mentionResolver>;
  onShowGroup: (entry: Entry) => void;
  onSelectProfile: (profile: ProfileName) => void;
  today: Date;
  onJump: (mention: MentionTarget) => void;
  onReplace: (start: number, length: number, text: string) => void;
  refocus: (start: number) => void;
};

// One text node per element: `caretAt` adds the offset in it to `data-start`.
function Pieces({ pieces, links }: { pieces: NotesPiece[]; links: Links }) {
  return pieces.map((piece) =>
    piece.kind === "link" ? (
      <a
        key={piece.start}
        data-start={piece.start}
        data-end={piece.end}
        href={piece.href}
        tabIndex={-1}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4"
      >
        {piece.text}
      </a>
    ) : piece.kind === "mention" ? (
      <MentionChip key={piece.start} mention={piece} links={links} />
    ) : (
      <span key={piece.start} data-start={piece.start}>
        {piece.text}
      </span>
    ),
  );
}

// Height and margin stay within the line (24px, 20px from `md` on), or a line
// with a chip would be taller than in the text area.
const CHIP =
  "mx-px mb-0.5 inline-flex h-5 max-w-full items-center gap-1 overflow-hidden rounded-sm border px-1.5 align-bottom text-xs leading-none font-normal whitespace-nowrap no-underline md:mb-px md:h-4.5";

// What is too long for the line shortens the name, never a single date.
const CHIP_NAME = "min-w-0 truncate leading-4 font-semibold";

function MentionChip({
  mention,
  links,
}: {
  mention: Extract<NotesPiece, { kind: "mention" }>;
  links: Links;
}) {
  const status = links.resolver.status(mention);
  const last = lastDay(mention);
  const past = last !== null && isPast(last, links.today);
  const replace = (text: string) => links.onReplace(mention.start, mention.text.length, text);
  const keepText = {
    label: m.mention_keep_text(),
    icon: <Type />,
    run: () => replace(mention.label),
  };
  if (status.kind === "ok") {
    const { entry } = status;
    const parts = isOne(mention) ? null : partsFor(mention.label, entry.subject);
    const kinds = parts ? (parts.kinds ?? []) : entry.subject.kind;
    return (
      <button
        type="button"
        tabIndex={-1}
        data-start={mention.start}
        data-end={mention.start + mention.text.length}
        title={isOne(mention) ? m.mention_show() : m.mention_show_next()}
        onClick={() => links.onJump(mention)}
        className={cn(
          CHIP,
          "cursor-pointer text-foreground hover:brightness-[0.97] dark:hover:brightness-125",
          kinds.length > 0 ? kindClass(kinds) : "border-border bg-secondary",
          past && STRUCK,
        )}
      >
        <b className={CHIP_NAME}>{parts?.name ?? entry.subject.name}</b>
        {kinds.length > 0 && <span className="shrink-0">{kinds.join(", ")}</span>}
        {parts?.group && <span className="shrink-0">{parts.group}</span>}
        <ChipDate mention={mention} />
      </button>
    );
  }
  if (status.kind === "off" || status.kind === "elsewhere") {
    const { entry } = status;
    return (
      <NoticeChip
        mention={mention}
        refocus={links.refocus}
        tone="muted"
        past={past}
        icon={<CircleSlash />}
        title={status.kind === "off" ? m.mention_off_title() : m.mention_elsewhere_title()}
        text={
          status.kind === "off"
            ? m.mention_off_text({ label: mention.label })
            : m.mention_elsewhere_text({ label: mention.label, profile: status.profile })
        }
        actions={[
          status.kind === "off"
            ? {
                label: m.details_show_group(),
                icon: <Layers />,
                run: () => links.onShowGroup(entry),
              }
            : {
                label: m.mention_switch_profile({ profile: status.profile }),
                icon: <ArrowRightLeft />,
                run: () => links.onSelectProfile(status.profile),
              },
          keepText,
        ]}
      />
    );
  }
  if (!isOne(mention)) {
    return (
      <NoticeChip
        mention={mention}
        refocus={links.refocus}
        tone="red"
        past={past}
        icon={<CircleAlert />}
        title={status.classLeft ? m.mention_dates_broken_title() : m.mention_class_broken_title()}
        text={
          status.classLeft
            ? m.mention_dates_broken_text({ label: mention.label })
            : m.mention_class_broken_text({ label: mention.label })
        }
        actions={[
          ...status.candidates.map(({ entry, text, time }) => ({
            label: m.mention_relink(),
            detail: [mentionLabel(entry.subject), time].filter(Boolean).join(" "),
            icon: <Link2 />,
            run: () => replace(text),
          })),
          keepText,
        ]}
      />
    );
  }
  const moved = status.candidates.find(({ entry }) =>
    namesClass(mention.label, entry.subject),
  )?.entry;
  return (
    <NoticeChip
      mention={mention}
      refocus={links.refocus}
      tone="red"
      past={past}
      icon={<CircleAlert />}
      title={m.mention_broken_title()}
      text={
        moved
          ? m.mention_moved_text({
              date: dayDateLabel(mention.days[0]),
              label: mention.label,
              time: formatTime(moved.meeting.startTime),
              old: mention.time,
            })
          : m.mention_broken_text({ date: dayDateLabel(mention.days[0]) })
      }
      actions={[
        ...[...new Map(status.candidates.map((one) => [one.text, one])).values()].map(
          ({ entry, text }) => ({
            label: m.mention_relink(),
            detail: `${entry.subject.kind.join(", ")}${entry.subject.group ? ` ${groupName(entry.subject.group)}` : ""} ${formatTime(entry.meeting.startTime)}`,
            icon: <Link2 />,
            run: () => replace(text),
          }),
        ),
        keepText,
      ]}
    />
  );
}

function ChipDate({ mention }: { mention: Extract<NotesPiece, { kind: "mention" }> }) {
  if (isOne(mention))
    return <span className="shrink-0 font-mono">{dayDateLabel(mention.days[0])}</span>;
  const mark = <Repeat aria-label={m.mention_every()} className="size-3 shrink-0" />;
  if (isEvery(mention)) return mark;
  const { from, until } = mention;
  const days = [...mention.days].sort();
  const span =
    from !== null && until !== null
      ? from <= until
        ? [`${dayDateLabel(from)}–${dayDateLabel(until)}`]
        : [
            m.mention_until({ date: dayDateLabel(until) }),
            m.mention_from({ date: dayDateLabel(from) }),
          ]
      : from !== null
        ? [m.mention_from({ date: dayDateLabel(from) })]
        : until !== null
          ? [m.mention_until({ date: dayDateLabel(until) })]
          : [];
  const day = (date: string) => (days.length > 1 ? shortDate(parseISO(date)) : dayDateLabel(date));
  const text = [...days.slice(0, 2).map(day), ...(days.length > 2 ? ["…"] : []), ...span].join(
    ", ",
  );
  return (
    <>
      {mark}
      <span className="min-w-0 truncate font-mono">
        {[text, mention.time].filter(Boolean).join(" ")}
      </span>
    </>
  );
}

// The chip's parts are flex items, which a `line-through` on the chip does not
// reach.
const STRUCK = "line-through decoration-[1.5px] *:line-through *:decoration-[1.5px]";

function NoticeChip({
  mention,
  refocus,
  tone,
  past,
  icon,
  title,
  text,
  actions,
}: {
  mention: Extract<NotesPiece, { kind: "mention" }>;
  refocus: Links["refocus"];
  tone: "muted" | "red";
  past: boolean;
  icon: ReactNode;
  title: string;
  text: string;
  actions: { label: string; detail?: string; icon: ReactNode; run: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const red = tone === "red";
  return (
    <Popup
      kind="popover"
      open={open}
      onOpenChange={setOpen}
      title={title}
      titleHidden
      align="start"
      className="gap-3 wrap-anywhere compact:w-80"
      trigger={
        <button
          type="button"
          tabIndex={-1}
          data-start={mention.start}
          data-end={mention.start + mention.text.length}
          className={cn(
            CHIP,
            "cursor-pointer border-dashed",
            red
              ? "border-red bg-red/10 text-red"
              : "border-muted-foreground/60 text-muted-foreground",
            past && STRUCK,
          )}
        >
          {red ? (
            <Unlink className="size-3 shrink-0" />
          ) : (
            <CircleSlash className="size-3 shrink-0" />
          )}
          <b className={CHIP_NAME}>{mention.label}</b>
          <ChipDate mention={mention} />
        </button>
      }
    >
      <div className="flex gap-2">
        <span
          className={cn(
            "mt-0.5 shrink-0 [&_svg]:size-4",
            red ? "text-red" : "text-muted-foreground",
          )}
        >
          {icon}
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{text}</p>
        </div>
      </div>
      <div className="-mx-2 flex flex-col">
        {actions.map((action, i) => (
          <Button
            key={i}
            variant="ghost"
            className="h-auto min-h-9 justify-start gap-2 px-2 py-1.5 text-left whitespace-normal"
            onClick={() => {
              setOpen(false);
              action.run();
              // The chip goes with its action: no popup can give the focus back to it.
              refocus(mention.start);
            }}
          >
            {action.icon}
            {action.label}
            {action.detail && (
              <span className="shrink-99999 font-mono text-xs text-muted-foreground">
                {action.detail}
              </span>
            )}
          </Button>
        ))}
      </div>
    </Popup>
  );
}

// Only what goes through the browser's own editing can be undone with Ctrl+Z.
function typeOver(textarea: HTMLTextAreaElement, text: string): boolean {
  const { from, to, inserted } = changedRange(textarea.value, text);
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(from, to);
  return document.execCommand("insertText", false, inserted) && textarea.value === text;
}

function shownIn(textarea: HTMLTextAreaElement): Shown {
  const { fontSize, lineHeight } = getComputedStyle(textarea);
  const { offsetWidth: width, clientHeight: height, scrollTop } = textarea;
  return { fontSize, lineHeight, width, height, scrollTop };
}

// Nothing tells where the caret is: a hidden copy with the text up to it is measured.
function caretLine(textarea: HTMLTextAreaElement, { fontSize, lineHeight, width }: Shown) {
  const { value, selectionEnd } = textarea;
  const copy = textarea.cloneNode() as HTMLTextAreaElement;
  copy.removeAttribute("aria-label");
  copy.style.cssText = `position:fixed;visibility:hidden;width:${width}px;height:0;min-height:0;overflow-y:scroll;font-size:${fontSize};line-height:${lineHeight}`;
  const word = /^\S*/.exec(value.slice(selectionEnd))![0];
  copy.value = value.slice(0, selectionEnd) + word;
  textarea.after(copy);
  const padding = Number.parseFloat(getComputedStyle(textarea).paddingTop);
  const bottom = copy.scrollHeight - padding;
  copy.remove();
  return { top: bottom - Number.parseFloat(lineHeight), bottom, padding };
}

// Out of sight, the user has scrolled away to read: then nothing moves.
function caretInSight(textarea: HTMLTextAreaElement, shown: Shown): boolean {
  const { top, bottom } = caretLine(textarea, shown);
  return bottom > shown.scrollTop && top < shown.scrollTop + shown.height;
}

// `setSelectionRange` does not scroll in Chromium.
function revealCaret(textarea: HTMLTextAreaElement) {
  const shown = shownIn(textarea);
  const { top, bottom, padding } = caretLine(textarea, shown);
  if (bottom > shown.scrollTop + shown.height) textarea.scrollTop = bottom + padding - shown.height;
  else if (top < shown.scrollTop) textarea.scrollTop = top - padding;
}

function lineEnd(notes: string, start: number): number {
  const end = notes.indexOf("\n", start);
  return end === -1 ? notes.length : end;
}

// Lines, links and chips carry `data-end`, too, as they show other text than they
// stand for: right of a line's last character is its end, after a link's `)` the
// link's.
function caretAt(x: number, y: number): number | null {
  let node: Node | null = null;
  let offset = 0;
  if (typeof document.caretPositionFromPoint === "function") {
    const position = document.caretPositionFromPoint(x, y);
    node = position?.offsetNode ?? null;
    offset = position?.offset ?? 0;
  } else if (typeof document.caretRangeFromPoint === "function") {
    // Safari before 18.4.
    const range = document.caretRangeFromPoint(x, y);
    node = range?.startContainer ?? null;
    offset = range?.startOffset ?? 0;
  }
  if (!node) return null;
  const row = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(
    "[data-line]",
  );
  if (row?.dataset.end !== undefined) {
    const range = document.createRange();
    range.selectNodeContents(row);
    const rects = range.getClientRects();
    const last = rects[rects.length - 1];
    const bottom = row.getBoundingClientRect().bottom;
    if (last && x > last.right && y >= last.top && y <= bottom) return Number(row.dataset.end);
  }
  if (node.nodeType === Node.TEXT_NODE) {
    const piece = node.parentElement?.closest<HTMLElement>("[data-start]");
    if (!piece) return null;
    if (piece.dataset.end !== undefined) {
      if (piece.tagName === "BUTTON") {
        const { left, width } = piece.getBoundingClientRect();
        return Number(x > left + width / 2 ? piece.dataset.end : piece.dataset.start);
      }
      if (offset >= (piece.textContent ?? "").length) return Number(piece.dataset.end);
    }
    return Number(piece.dataset.start) + offset;
  }
  const line = node instanceof HTMLElement ? node.closest<HTMLElement>("[data-start]") : null;
  return line ? Number(line.dataset.start) : null;
}
