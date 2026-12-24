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
import { brokenField, problemId } from "@/components/brokenField";
import { LazyCalendar } from "@/components/LazyCalendar";
import { OverridesContext } from "@/components/OverridesContext";
import { SuggestInput, type Suggestion } from "@/components/SuggestInput";
import { useInitialFocus } from "@/hooks/useInitialFocus";
import {
  breaksHash,
  isDuplicate,
  Kind,
  REPEAT_TYPES,
  sameSubject,
  type Day,
  type RepeatType,
} from "@/lib/primitives/subject";
import { useStep } from "@/lib/ohmtools/steps";
import type { Timetable, TimetableSubjectExtra } from "@/lib/primitives/timetable";
import type { Subjects } from "@/lib/primitives/subject";
import { DAYS } from "@/lib/primitives/week";
import { MAX_CATEGORY } from "@/lib/primitives/group";
import { degreeTableOf } from "@/lib/primitives/overrides";
import {
  draftOf,
  hasTimes,
  nextDate,
  orderedKinds,
  slotEnd,
  subjectOfDraft,
  suggestionsFor,
  withDates,
  type DraftProblem,
  type SlotDraft,
  type SubjectDraft,
  type Suggestions,
} from "@/lib/edit";
import {
  dayName,
  isClassDate,
  kindName,
  programIn,
  repeatTypeName,
  subjectName,
} from "@/lib/subjects";

export type SubjectTarget = { timetable: Timetable; index: number | null };

type Props = {
  target: SubjectTarget | null;
  library: readonly Timetable[];
  onOpenChange: (open: boolean) => void;
  onSave: (subjects: Subjects<TimetableSubjectExtra>) => void;
  onDelete: (index: number) => void;
};

const KINDS = Object.values(Kind);

export function SubjectDialog({ target, library, onOpenChange, onSave, onDelete }: Props) {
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
  const narrow = useStep() === "narrow";
  const { timetable, index } = target;
  const original = index === null ? null : timetable.subjects.getSubject(index);
  const [draft, setDraft] = useState<SubjectDraft>(() => draftOf(original ?? undefined));
  const [tried, setTried] = useState(false);
  const id = useId();
  // It stays mounted while closed, and its index may name another class by now.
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
  // Merely trimmed is unchanged, too: a file's trailing space should not end the
  // catalog's updates.
  const reread = subjectOfDraft(draftOf(original ?? undefined));
  const trimmed = original !== null && "subject" in reread ? reread.subject : null;
  const unchanged =
    subject !== null &&
    original !== null &&
    (sameSubject(subject, original) || (trimmed !== null && sameSubject(subject, trimmed)));
  // A class and its fresh copy are the same until one is edited.
  const duplicate =
    subject !== null && !unchanged && isDuplicate(timetable.subjects, subject, index ?? undefined);
  const problems = new Set(tried ? result.problems : []);
  const quoteProblem = (text: string) =>
    problems.has("quote") && breaksHash(text.trim()) ? m.subject_error_quote() : null;
  const { degrees } = use(OverridesContext);
  const table = degreeTableOf(programIn(degrees, draft.degreeProgram), degrees);
  const suggestions = suggestionsFor(
    library,
    draft,
    Object.values(table ?? {}).map((info) => info.code),
  );
  // The draft's own stays listed without its file, so an edit never drops it silently.
  const programs = [
    ...new Set([...Object.keys(degrees), draft.degreeProgram].filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const programItems = [
    { value: "", label: m.subject_degree_program_none() },
    ...programs.map((program) => ({ value: program, label: program })),
  ];

  const change = (patch: Partial<SubjectDraft>) =>
    setDraft((previous) => ({ ...previous, ...patch }));

  const nameField = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(open, nameField);
  const form = useRef<HTMLFormElement>(null);
  // The form is longer than the screen: a refused press goes to the first problem.
  const save = () => {
    if (!subject) {
      flushSync(() => setTried(true));
      const problem = form.current?.querySelector<HTMLElement>("[data-problem-of]");
      const broken = document.getElementById(problem?.dataset.problemOf ?? "");
      broken?.scrollIntoView({ block: "center" });
      broken?.focus({ preventScroll: true });
      return;
    }
    if (duplicate || unchanged) return;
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
      initialFocus={narrow ? undefined : initialFocus}
      title={index === null ? m.subject_add_title() : m.subject_edit_title()}
      description={m.subject_dialog_text({ timetable: timetable.name })}
      closeLabel={m.panel_close()}
      backLabel={m.panel_back()}
      page
      // The rows without `compact:`: on a phone turned upright the style sheet would
      // drop them before React moves the form, which then grows to its full height
      // and loses how far it was scrolled.
      className="wrap-anywhere grid-rows-[auto_minmax(0,1fr)_auto]"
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
        // With room for what the region would cut off: focus rings, and the button of
        // `Expand`, which stands 10px out to the left.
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
            {...brokenField(id + "name", problems.has("name") || quoteProblem(draft.name) !== null)}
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

        <Field
          label={m.subject_kinds()}
          field={id + "kinds"}
          problem={problemOf(problems, "kinds")}
        >
          <ToggleGroup
            aria-label={m.subject_kinds()}
            variant="outline"
            size="sm"
            multiple
            className="flex-wrap"
            value={draft.kinds}
            onValueChange={(values) =>
              change({
                kinds: orderedKinds(
                  KINDS.filter((kind) => values.includes(kind)),
                  original?.kind,
                ),
              })
            }
          >
            {KINDS.map((kind, i) => (
              <ToggleGroupItem
                key={kind}
                value={kind}
                title={kind}
                {...(i === 0 && describedButton(id + "kinds", problems.has("kinds")))}
              >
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
            {...brokenField(id + "group", problems.has("group"))}
          />
        </Field>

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
            {...brokenField(id + "note", quoteProblem(draft.note) !== null)}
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

        {/* Enter in any field saves. */}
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

// Kinds and dates have no field: the first kind and "Add date" stand in. aria-invalid
// is not for buttons.
function describedButton(field: string, broken: boolean) {
  return { id: field, "aria-describedby": broken ? problemId(field) : undefined };
}

// Not spoken as it appears, unlike `FieldError`: Save goes to the first broken
// field, where it is read.
function Problem({
  field,
  className,
  children,
}: {
  field: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p
      id={problemId(field)}
      data-problem-of={field}
      className={cn("text-xs text-destructive", className)}
    >
      {children}
    </p>
  );
}

function Field({
  label,
  htmlFor,
  field = htmlFor ?? "",
  problem,
  className,
  children,
}: {
  label: string;
  className?: string;
  htmlFor?: string;
  field?: string;
  problem?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={htmlFor} className="text-muted-foreground">
        {label}
      </Label>
      {children}
      {problem && <Problem field={field}>{problem}</Problem>}
    </div>
  );
}

function Notice({ destructive, children }: { destructive?: boolean; children: React.ReactNode }) {
  return (
    <p
      role={destructive ? "alert" : undefined}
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
          {...brokenField(id + "start", invalid)}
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
          {...brokenField(id + "start", invalid)}
          onChange={(event) => onChange({ ...slot, end: event.target.value })}
        />
      </Field>
      {invalid && (
        <Problem field={id + "start"} className="col-span-2">
          {m.subject_error_time()}
        </Problem>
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
          {...brokenField(id + "location", location !== null)}
        />
      </Field>
      <Field label={m.subject_professor()} htmlFor={id + "professor"} problem={professor}>
        <SuggestInput
          id={id + "professor"}
          value={slot.professor}
          onValueChange={(professor) => onChange({ ...slot, professor })}
          suggestions={plain(suggestions.professors)}
          {...brokenField(id + "professor", professor !== null)}
        />
      </Field>
    </div>
  );
}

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
                    {...brokenField(`${id}date-${i}`, badDate(dated))}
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
                <Problem field={`${id}date-${i}`}>{m.subject_error_date()}</Problem>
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
      {problems.has("dates") && <Problem field={id + "add"}>{m.subject_error_dates()}</Problem>}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="self-start"
        {...describedButton(id + "add", problems.has("dates"))}
        onClick={() => onChange([...dates, nextDate(draft, new Date())])}
      >
        <CalendarPlus data-icon="inline-start" />
        {dates.length === 0 ? m.subject_add_date() : m.subject_next_date()}
      </Button>
      {/* In place: over a dialog no popover opens. */}
      <Expand title={m.subject_pick_dates()} icon={<CalendarRange data-icon="inline-start" />}>
        <LazyCalendar
          mode="multiple"
          selected={valid}
          defaultMonth={valid[valid.length - 1]}
          onSelect={(picked) => onChange(withDates(draft, picked ?? []))}
          className="bg-transparent p-0"
        />
      </Expand>
    </div>
  );
}
