import { use, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { parseISO } from "date-fns";
import { AlertTriangle, CalendarPlus, CalendarRange, Trash2 } from "lucide-react";
import { cn } from "cn";
import { m } from "@/i18n";
import { Expand } from "@/components/ohmtools/expand";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LazyCalendar } from "@/components/LazyCalendar";
import { OverridesContext } from "@/components/OverridesContext";
import { SuggestInput, type Suggestion } from "@/components/SuggestInput";
import {
  breaksHash,
  isDuplicate,
  Kind,
  REPEAT_TYPES,
  sameSubject,
  type Day,
  type RepeatType,
} from "@/lib/primitives/subject";
import type { Timetable, TimetableSubjectExtra } from "@/lib/primitives/timetable";
import type { Subjects } from "@/lib/primitives/subject";
import { DAYS } from "@/lib/primitives/week";
import { MAX_CATEGORY } from "@/lib/primitives/group";
import { degreeTableOf } from "@/lib/primitives/overrides";
import {
  draftOf,
  hasTimes,
  nextDate,
  slotEnd,
  subjectOfDraft,
  suggestionsFor,
  withDates,
  type DraftProblem,
  type SlotDraft,
  type SubjectDraft,
  type Suggestions,
} from "@/lib/edit";
import { dayName, isClassDate, kindName, repeatTypeName, subjectName } from "@/lib/subjects";

// What the editor works on: a subject of the timetable by index, or a new one.
export type SubjectTarget = { timetable: Timetable; index: number | null };

type Props = {
  target: SubjectTarget | null;
  // Every timetable on the device: the suggestions are learnt from them.
  library: readonly Timetable[];
  onOpenChange: (open: boolean) => void;
  // The timetable's subjects after the edit or addition.
  onSave: (subjects: Subjects<TimetableSubjectExtra>) => void;
  // Deletes the edited class: no question, the toast offers "Undo".
  onDelete: (index: number) => void;
};

const KINDS = Object.values(Kind);

// One dialog to add, edit and delete a subject (`Popup`: a dialog, a drawer
// on phones). It never saves a subject the timetable already holds in exactly
// that form. That any change ends a catalog timetable's catalog updates was
// asked about before it opened, in `SubjectEditor`.
export function SubjectDialog({ target, library, onOpenChange, onSave, onDelete }: Props) {
  // The last target stays while the dialog closes, so it leaves with its
  // content.
  const [shown, setShown] = useState(target);
  if (target !== null && target !== shown) setShown(target);
  if (!shown) return null;
  return (
    <SubjectEditor
      key={`${shown.timetable.name}/${shown.index ?? "new"}`}
      open={target !== null}
      onOpenChange={onOpenChange}
      target={shown}
      library={library}
      onClose={() => onOpenChange(false)}
      onSave={onSave}
      onDelete={onDelete}
    />
  );
}

function SubjectEditor({
  open,
  onOpenChange,
  target,
  library,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: SubjectTarget;
  library: readonly Timetable[];
  onClose: () => void;
  onSave: (subjects: Subjects<TimetableSubjectExtra>) => void;
  onDelete: (index: number) => void;
}) {
  const { timetable, index } = target;
  const original = index === null ? null : timetable.subjects.getSubject(index);
  const [draft, setDraft] = useState<SubjectDraft>(() => draftOf(original ?? undefined));
  // Field problems show once the user tried to save, not while they type.
  const [tried, setTried] = useState(false);
  const id = useId();
  // Every opening starts from the stored subject: the editor stays mounted
  // while closed, and the same timetable and index may name another class by
  // now (one before it deleted) or none ("Add" again). Only the fields are
  // keyed per opening, the `Popup` stays (`components/NOTES.md`).
  const [wasOpen, setWasOpen] = useState(open);
  const [openings, setOpenings] = useState(0);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setOpenings(openings + 1);
      setDraft(draftOf(original ?? undefined));
      setTried(false);
    }
  }

  const result = subjectOfDraft(draft);
  const subject = "subject" in result ? result.subject : null;
  // The form trims what it reads: a subject stored with a space at an end
  // (catalog, files) is unchanged as long as the form gives it back trimmed.
  const reread = subjectOfDraft(draftOf(original ?? undefined));
  const trimmed = original !== null && "subject" in reread ? reread.subject : null;
  const unchanged =
    subject !== null &&
    original !== null &&
    (sameSubject(subject, original) || (trimmed !== null && sameSubject(subject, trimmed)));
  // Not while unchanged: a class and its fresh copy (`SubjectCopyDialog`) are
  // the same until one is edited.
  const duplicate =
    subject !== null && !unchanged && isDuplicate(timetable.subjects, subject, index ?? undefined);
  const problems = new Set(tried ? result.problems : []);
  // The field whose text the hash could not tell apart says so.
  const quoteProblem = (text: string) =>
    problems.has("quote") && breaksHash(text.trim()) ? m.subject_error_quote() : null;
  const { degrees } = use(OverridesContext);
  // Name hints come from the draft's own degree file only, its codes as
  // written there: the table's keys are upper case.
  const table = degreeTableOf(draft.degreeProgram || undefined, degrees);
  const suggestions = suggestionsFor(
    library,
    draft,
    Object.values(table ?? {}).map((info) => info.code),
  );
  // Every file on the device; the draft's own stays listed even when its file
  // is not, so an edit never drops it silently.
  const programs = [
    ...new Set([...Object.keys(degrees), draft.degreeProgram].filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  // "" is none.
  const programItems = [
    { value: "", label: m.subject_degree_program_none() },
    ...programs.map((program) => ({ value: program, label: program })),
  ];

  const change = (patch: Partial<SubjectDraft>) =>
    setDraft((previous) => ({ ...previous, ...patch }));

  const nameField = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const save = () => {
    if (!subject) {
      // The messages stand at their fields, mostly scrolled out of sight of
      // the button: go to the first one. On every refused press, so not in an
      // effect on `tried`, which stays true.
      flushSync(() => setTried(true));
      const broken = form.current?.querySelector<HTMLElement>(
        "[aria-invalid=true], [data-problem]",
      );
      broken?.scrollIntoView({ block: "center" });
      broken?.focus({ preventScroll: true });
      return;
    }
    if (duplicate || unchanged) return;
    // An edited subject keeps its place and selection, a new one arrives
    // enabled.
    onSave(
      index === null
        ? timetable.subjects.withAdded(subject, { enabled: true })
        : timetable.subjects.withSubject(index, subject),
    );
    onClose();
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={onClose}
      initialFocus={nameField}
      title={index === null ? m.subject_add_title() : m.subject_edit_title()}
      description={m.subject_dialog_text({ timetable: timetable.name })}
      closeLabel={m.panel_close()}
      backLabel={m.panel_back()}
      // Phones: a page of its own, the form is longer than a screen.
      page
      // Taller than the screen: header and footer stay, the form scrolls.
      className="compact:grid-rows-[auto_minmax(0,1fr)_auto]"
      footer={
        <>
          {index !== null && (
            <Button
              variant="ghost"
              className="text-destructive compact:mr-auto"
              onClick={() => {
                onDelete(index);
                onClose();
              }}
            >
              <Trash2 data-icon="inline-start" />
              {m.subject_delete()}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {m.cancel()}
          </Button>
          <Button disabled={duplicate || unchanged} onClick={save}>
            {index === null ? m.subject_add_confirm() : m.profile_save()}
          </Button>
        </>
      }
    >
      <form
        key={openings}
        ref={form}
        className="relative -mx-4 -my-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-1"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field
          label={m.subject_name()}
          htmlFor={id + "name"}
          problem={problemOf(problems, "name") ?? quoteProblem(draft.name)}
        >
          <SuggestInput
            ref={nameField}
            id={id + "name"}
            value={draft.name}
            onValueChange={(name) => change({ name })}
            suggestions={suggestions.names.map((code) => {
              const full = subjectName(code, draft.degreeProgram, degrees);
              return { value: code, hint: full === code ? undefined : full };
            })}
            aria-invalid={problems.has("name") || quoteProblem(draft.name) !== null || undefined}
          />
        </Field>

        <Field
          label={m.subject_degree_program()}
          htmlFor={id + "program"}
          problem={quoteProblem(draft.degreeProgram)}
        >
          <Popup
            kind="select"
            id={id + "program"}
            value={draft.degreeProgram}
            onValueChange={(program) => change({ degreeProgram: program })}
            items={programItems}
            title={m.subject_degree_program()}
          />
        </Field>

        <Field label={m.subject_kinds()} problem={problemOf(problems, "kinds")}>
          <ToggleGroup
            variant="outline"
            size="sm"
            multiple
            className="flex-wrap"
            value={draft.kinds}
            // The kinds keep their file order ("Ue,SU" stays): it is part of
            // the subject's key, which ties its classes together. A new kind
            // goes last.
            onValueChange={(values) =>
              change({
                kinds: [
                  ...draft.kinds.filter((kind) => values.includes(kind)),
                  ...KINDS.filter((kind) => values.includes(kind) && !draft.kinds.includes(kind)),
                ],
              })
            }
          >
            {KINDS.map((kind) => (
              <ToggleGroupItem key={kind} value={kind} title={kind}>
                {kindName(kind)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>

        <Field
          label={m.subject_group_label()}
          htmlFor={id + "group"}
          problem={problemOf(problems, "group")}
        >
          <SuggestInput
            id={id + "group"}
            placeholder={m.subject_group_placeholder()}
            value={draft.group}
            onValueChange={(group) => change({ group })}
            suggestions={suggestions.groups.map((value) => ({ value }))}
            aria-invalid={problems.has("group") || undefined}
          />
        </Field>

        {/* The rhythms' names are long: a row of their own on phones, all but
            the day's width from compact on. */}
        <div className="flex flex-col gap-4 compact:flex-row">
          <Field label={m.subject_repeat()} htmlFor={id + "repeat"} className="compact:flex-1">
            <Popup<RepeatType>
              kind="select"
              id={id + "repeat"}
              value={draft.type}
              onValueChange={(type) => change({ type })}
              items={REPEAT_TYPES.map((type) => ({ value: type, label: repeatTypeName(type) }))}
              title={m.subject_repeat()}
            />
          </Field>
          {draft.type !== "I" && (
            <Field
              label={m.subject_day()}
              htmlFor={id + "day"}
              className="compact:w-28 compact:shrink-0"
            >
              <Popup<Day>
                kind="select"
                id={id + "day"}
                value={draft.day}
                onValueChange={(day) => change({ day })}
                items={DAYS.map((day) => ({ value: day, label: dayName(day) }))}
                title={m.subject_day()}
              />
            </Field>
          )}
        </div>

        {draft.type === "I" ? (
          <DatesEditor
            draft={draft}
            suggestions={suggestions}
            problems={problems}
            quoteProblem={quoteProblem}
            onChange={(dates) => change({ dates })}
          />
        ) : (
          <SlotEditor
            slot={draft.slot}
            suggestions={suggestions}
            timeProblem={problems.has("time")}
            quoteProblem={quoteProblem}
            onChange={(slot) => change({ slot })}
          />
        )}

        <Field label={m.subject_note()} htmlFor={id + "note"} problem={quoteProblem(draft.note)}>
          <Input
            id={id + "note"}
            value={draft.note}
            aria-invalid={quoteProblem(draft.note) !== null || undefined}
            onChange={(event) => change({ note: event.target.value })}
          />
        </Field>

        <label className="flex items-start gap-2">
          <Checkbox
            className="mt-0.5"
            checked={draft.onDemand}
            aria-describedby={id + "on-demand"}
            onCheckedChange={(checked) => change({ onDemand: checked === true })}
          />
          <span className="flex flex-col gap-0.5">
            {m.subject_on_demand()}
            <span id={id + "on-demand"} className="text-xs text-muted-foreground">
              {m.subject_on_demand_hint()}
            </span>
          </span>
        </label>

        {/* Enter in any field saves; the footer holds the visible button. */}
        <button type="submit" hidden />
      </form>

      {(duplicate || (timetable.origin.kind === "catalog" && index !== null)) && (
        <div className="flex flex-col gap-4">
          {timetable.origin.kind === "catalog" && index !== null && (
            <Notice>{m.subject_catalog_warning({ timetable: timetable.name })}</Notice>
          )}
          {duplicate && <Notice destructive>{m.subject_error_duplicate()}</Notice>}
        </div>
      )}
    </Popup>
  );
}

const PROBLEM_TEXT: Record<DraftProblem, () => string> = {
  name: () => m.subject_error_name(),
  kinds: () => m.subject_error_kinds(),
  group: () => m.subject_error_group({ max: MAX_CATEGORY }),
  quote: () => m.subject_error_quote(),
  time: () => m.subject_error_time(),
  dates: () => m.subject_error_dates(),
  date: () => m.subject_error_date(),
};

function problemOf(problems: ReadonlySet<DraftProblem>, problem: DraftProblem): string | null {
  return problems.has(problem) ? PROBLEM_TEXT[problem]() : null;
}

function Field({
  label,
  htmlFor,
  problem,
  className,
  children,
}: {
  label: string;
  className?: string;
  htmlFor?: string;
  // What is wrong with the field, worded; nothing while it is fine.
  problem?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={htmlFor} className="text-muted-foreground">
        {label}
      </Label>
      {children}
      {problem && (
        <p data-problem className="text-xs text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

function Notice({ destructive, children }: { destructive?: boolean; children: React.ReactNode }) {
  return (
    <p
      className={
        destructive
          ? "flex items-start gap-2 text-xs text-destructive"
          : "flex items-start gap-2 text-xs text-muted-foreground"
      }
    >
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

// Start and end with the usual slots in their lists; a start that begins a
// usual slot fills in its end, unless the user already set one of their own.
// Judged when the start field is entered: typing passes through times in
// between (09:45, 08:45, 08:00) that begin no usual slot. What is wrong with
// the two stands right under them.
function TimeInputs({
  slot,
  suggestions,
  invalid,
  onChange,
}: {
  slot: SlotDraft;
  suggestions: Suggestions;
  invalid: boolean;
  onChange: (slot: SlotDraft) => void;
}) {
  const id = useId();
  const ownEnd = useRef(false);
  const setStart = (start: string) => {
    const end = slotEnd(suggestions, start);
    onChange({ ...slot, start, end: end && !ownEnd.current ? end : slot.end });
  };
  return (
    <div className="grid grid-cols-2 gap-4">
      <Field label={m.subject_start()} htmlFor={id + "start"}>
        <Input
          id={id + "start"}
          type="time"
          list={id + "starts"}
          value={slot.start}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id + "problem" : undefined}
          onFocus={() => {
            ownEnd.current = slot.end !== "" && slot.end !== slotEnd(suggestions, slot.start);
          }}
          onChange={(event) => setStart(event.target.value)}
        />
      </Field>
      <Field label={m.subject_end()} htmlFor={id + "end"}>
        <Input
          id={id + "end"}
          type="time"
          list={id + "ends"}
          value={slot.end}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id + "problem" : undefined}
          onChange={(event) => onChange({ ...slot, end: event.target.value })}
        />
      </Field>
      {invalid && (
        <p id={id + "problem"} data-problem className="col-span-2 text-xs text-destructive">
          {m.subject_error_time()}
        </p>
      )}
      <datalist id={id + "starts"}>
        {suggestions.slots.map((one) => (
          <option key={one.start + one.end} value={one.start} />
        ))}
      </datalist>
      <datalist id={id + "ends"}>
        {suggestions.slots.map((one) => (
          <option key={one.start + one.end} value={one.end} />
        ))}
      </datalist>
    </div>
  );
}

function PlaceInputs({
  slot,
  suggestions,
  quoteProblem,
  onChange,
}: {
  slot: SlotDraft;
  suggestions: Suggestions;
  quoteProblem: (text: string) => string | null;
  onChange: (slot: SlotDraft) => void;
}) {
  const id = useId();
  const plain = (values: string[]): Suggestion[] => values.map((value) => ({ value }));
  const location = quoteProblem(slot.location);
  const professor = quoteProblem(slot.professor);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label={m.subject_location()} htmlFor={id + "location"} problem={location}>
        <SuggestInput
          id={id + "location"}
          value={slot.location}
          onValueChange={(location) => onChange({ ...slot, location })}
          suggestions={plain(suggestions.locations)}
          aria-invalid={location !== null || undefined}
        />
      </Field>
      <Field label={m.subject_professor()} htmlFor={id + "professor"} problem={professor}>
        <SuggestInput
          id={id + "professor"}
          value={slot.professor}
          onValueChange={(professor) => onChange({ ...slot, professor })}
          suggestions={plain(suggestions.professors)}
          aria-invalid={professor !== null || undefined}
        />
      </Field>
    </div>
  );
}

// A weekly slot: the usual times as one-click chips, then start, end and
// where.
function SlotEditor({
  slot,
  suggestions,
  timeProblem,
  quoteProblem,
  onChange,
}: {
  slot: SlotDraft;
  suggestions: Suggestions;
  timeProblem: boolean;
  quoteProblem: (text: string) => string | null;
  onChange: (slot: SlotDraft) => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <TimeInputs
          slot={slot}
          suggestions={suggestions}
          invalid={timeProblem}
          onChange={onChange}
        />
        <SlotChips slot={slot} suggestions={suggestions} onChange={onChange} />
      </div>
      <PlaceInputs
        slot={slot}
        suggestions={suggestions}
        quoteProblem={quoteProblem}
        onChange={onChange}
      />
    </>
  );
}

function SlotChips({
  slot,
  suggestions,
  onChange,
}: {
  slot: SlotDraft;
  suggestions: Suggestions;
  onChange: (slot: SlotDraft) => void;
}) {
  if (suggestions.slots.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={m.subject_slots()}>
      {suggestions.slots.map((one) => {
        const current = one.start === slot.start && one.end === slot.end;
        return (
          <Button
            key={one.start + one.end}
            type="button"
            variant={current ? "secondary" : "ghost"}
            size="xs"
            className="tabular-nums"
            aria-pressed={current}
            onClick={() => onChange({ ...slot, start: one.start, end: one.end })}
          >
            {one.start}-{one.end}
          </Button>
        );
      })}
    </div>
  );
}

// Listed dates, each with its own time and room, and the usual slots as chips
// like the weekly slot has. "A week later" repeats the last one; the calendar
// picks many at once, each new one taking the time and room of the last.
function DatesEditor({
  draft,
  suggestions,
  problems,
  quoteProblem,
  onChange,
}: {
  draft: SubjectDraft;
  suggestions: Suggestions;
  problems: ReadonlySet<DraftProblem>;
  quoteProblem: (text: string) => string | null;
  onChange: (dates: SubjectDraft["dates"]) => void;
}) {
  const { dates } = draft;
  const id = useId();
  const setRow = (i: number, patch: Partial<SubjectDraft["dates"][number]>) =>
    onChange(dates.map((one, j) => (j === i ? { ...one, ...patch } : one)));
  // Said in the row itself: below a long list nobody saw it.
  const badDate = (dated: SubjectDraft["dates"][number]) =>
    problems.has("date") && !isClassDate(dated.date);
  const valid = dates
    .filter((dated) => isClassDate(dated.date))
    .map((dated) => parseISO(dated.date));
  return (
    <div className="flex flex-col gap-2">
      <Label className="text-muted-foreground">{m.subject_dates()}</Label>
      {dates.length > 0 && (
        <ul className="flex flex-col divide-y">
          {dates.map((dated, i) => (
            <li key={i} className="flex flex-col gap-2 py-3 first:pt-0">
              <div className="flex items-end gap-2">
                <Field label={m.subject_date()} htmlFor={`${id}date-${i}`} className="flex-1">
                  <Input
                    id={`${id}date-${i}`}
                    type="date"
                    value={dated.date}
                    aria-invalid={badDate(dated) || undefined}
                    aria-describedby={badDate(dated) ? `${id}date-${i}-problem` : undefined}
                    onChange={(event) => setRow(i, { date: event.target.value })}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  title={m.subject_remove_date()}
                  aria-label={m.subject_remove_date()}
                  onClick={() => onChange(dates.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
              {badDate(dated) && (
                <p id={`${id}date-${i}-problem`} data-problem className="text-xs text-destructive">
                  {m.subject_error_date()}
                </p>
              )}
              <TimeInputs
                slot={dated}
                suggestions={suggestions}
                invalid={problems.has("time") && !hasTimes(dated)}
                onChange={(slot) => setRow(i, slot)}
              />
              <SlotChips
                slot={dated}
                suggestions={suggestions}
                onChange={(slot) => setRow(i, slot)}
              />
              <PlaceInputs
                slot={dated}
                suggestions={suggestions}
                quoteProblem={quoteProblem}
                onChange={(slot) => setRow(i, slot)}
              />
            </li>
          ))}
        </ul>
      )}
      {problems.has("dates") && (
        <p data-problem className="text-xs text-destructive">
          {m.subject_error_dates()}
        </p>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => onChange([...dates, nextDate(draft, new Date())])}
      >
        <CalendarPlus data-icon="inline-start" />
        {dates.length === 0 ? m.subject_add_date() : m.subject_next_date()}
      </Button>
      {/* Many dates at once: a month opening in place (`Expand`), not a
          popover, which would stand over the dialog (DESIGN.md, "Popups"). */}
      <Expand title={m.subject_pick_dates()} icon={<CalendarRange data-icon="inline-start" />}>
        <LazyCalendar
          mode="multiple"
          selected={valid}
          defaultMonth={valid[valid.length - 1]}
          onSelect={(picked) => onChange(withDates(draft, picked ?? []))}
          // Its own ground is a card's or a popover's, not a dialog's glass.
          className="bg-transparent p-0"
        />
      </Expand>
    </div>
  );
}
