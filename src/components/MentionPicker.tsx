import { use, useState, type Dispatch, type ReactElement, type SetStateAction } from "react";
import { CalendarDays, Check, ChevronLeft, StickyNote } from "lucide-react";
import { parseISO } from "date-fns";
import { cn } from "cn";
import { getLocale, m } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popup } from "@/components/ohmtools/popup";
import { OverridesContext } from "@/components/OverridesContext";
import { groupName } from "@/lib/primitives/group";
import type { SemesterDates } from "@/lib/primitives/meta";
import { formatTime } from "@/lib/primitives/subject";
import type { Timetable } from "@/lib/primitives/timetable";
import type { Entry } from "@/lib/layout";
import { kindClass } from "@/lib/kinds";
import {
  datesByLabel,
  isPast,
  mentionLabel,
  mentionMatches,
  mentionToken,
  parseMentionQuery,
  pickedTokens,
  pickerRange,
  pickerRows,
  pickKey,
  seriesIn,
  severalADay,
  type Mention,
  type PickerState,
} from "@/lib/mentions";
import { dayDateLabel, dayName, kindNames, subjectName, timeRangeLabel } from "@/lib/subjects";
import { useStep } from "@/lib/ohmtools/steps";

// First the classes, then the dates of one, the same on every step. Picking in the
// timetable itself was too much (user decisions).
export function MentionPicker({
  trigger,
  open,
  onOpenChange,
  timetables,
  dates,
  today,
  mentions,
  state,
  onState,
  onPick,
}: {
  trigger: ReactElement<Record<string, unknown>>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timetables: readonly Timetable[];
  dates: SemesterDates | null;
  today: Date;
  mentions: readonly Mention[];
  state: PickerState;
  onState: Dispatch<SetStateAction<PickerState>>;
  onPick: (token: string) => void;
}) {
  return (
    <Popup
      kind="popover"
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={m.mention_title()}
      titleHidden
      align="start"
      className="gap-3 compact:w-80"
    >
      {open && (
        <PickerBody
          timetables={timetables}
          dates={dates}
          today={today}
          mentions={mentions}
          state={state}
          onState={onState}
          onPick={onPick}
        />
      )}
    </Popup>
  );
}

function PickerBody({
  timetables,
  dates,
  today,
  mentions,
  state,
  onState,
  onPick,
}: {
  timetables: readonly Timetable[];
  dates: SemesterDates | null;
  today: Date;
  mentions: readonly Mention[];
  state: PickerState;
  onState: Dispatch<SetStateAction<PickerState>>;
  onPick: (token: string) => void;
}) {
  const overrides = use(OverridesContext);
  const narrow = useStep() === "narrow";
  const { query, shown, picked } = state;
  const setShown = (next: string | null) => onState((was) => ({ ...was, shown: next }));
  const [series] = useState(() =>
    seriesIn(timetables, dates, pickerRange(timetables, dates, today)),
  );
  const [byLabel] = useState(() => datesByLabel(series));
  const parsed = parseMentionQuery(query, today);
  const haystack = ({ subject, meeting }: Entry) =>
    [
      subject.name,
      subjectName(subject.name, subject.degreeProgram, overrides.degrees),
      subject.kind.join(" "),
      kindNames(subject.kind),
      subject.group ? groupName(subject.group) : "",
      meeting.location,
      meeting.professor,
    ].join(" ");
  const rows = pickerRows(series, parsed, haystack, today);
  const noted = (entry: Entry) => mentions.some((mention) => mentionMatches(mention, entry));
  const isPicked = (entry: Entry) => picked.has(pickKey(entry));
  const pick = (entries: readonly Entry[], on: boolean) =>
    onState((was) => {
      const next = new Map(was.picked);
      for (const entry of entries) {
        if (on) next.set(pickKey(entry), entry);
        else next.delete(pickKey(entry));
      }
      return { ...was, picked: next };
    });
  const toggle = (entry: Entry) => pick([entry], !isPicked(entry));
  const insert = () => onPick(pickedTokens([...picked.values()], series).join(" "));

  const bar = (
    <div className="-mx-4 flex items-center gap-2 border-t px-4 pt-3 compact:-mx-2.5 compact:px-2.5">
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
        {picked.size === 0 ? m.mention_picked_none() : m.mention_picked({ count: picked.size })}
      </p>
      <Button disabled={picked.size === 0} className={cn(narrow && "h-11")} onClick={insert}>
        {m.mention_insert()}
      </Button>
    </div>
  );

  const all = shown === null ? undefined : byLabel.get(shown);
  if (all) {
    return (
      <>
        <DatesStep
          dates={all}
          today={today}
          narrow={narrow}
          noted={noted}
          isPicked={isPicked}
          onBack={() => setShown(null)}
          onToggle={toggle}
          onPickAll={(on) => pick(all, on)}
        />
        {bar}
      </>
    );
  }

  const onDate = rows.every(({ entry }) => entry.meeting.date === parsed.date) ? parsed.date : null;
  const caption =
    series.length === 0
      ? m.mention_empty()
      : rows.length === 0
        ? m.mention_none()
        : onDate !== null
          ? m.mention_on_date({ count: rows.length, date: dayDateLabel(onDate) })
          : parsed.week !== null
            ? m.mention_in_week({ count: rows.length, week: String(parsed.week) })
            : m.mention_next();

  return (
    <>
      <Input
        autoFocus={!narrow}
        enterKeyHint="done"
        aria-label={m.mention_search_label()}
        placeholder={m.mention_search()}
        value={query}
        onChange={(event) => {
          const { value } = event.target;
          onState((was) => ({ ...was, query: value }));
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (picked.size > 0) insert();
          else if (rows.length > 0) onPick(mentionToken(rows[0].entry));
        }}
        className={cn(narrow && "h-11")}
      />
      <p className="text-xs text-muted-foreground">{caption}</p>
      {rows.length > 0 && (
        <div className="-mx-2 flex flex-col compact:max-h-72 compact:overflow-y-auto">
          {rows.map(({ series: one, entry, exact }, i) => (
            <div
              key={`${one.key}/${entry.meeting.date}`}
              className={cn(
                "flex items-center rounded-md",
                i === 0 && picked.size === 0 && "bg-accent",
              )}
            >
              <Button
                variant="ghost"
                aria-pressed={isPicked(entry)}
                className={cn(
                  "h-auto min-w-0 flex-1 justify-start gap-2.5 px-2 text-left",
                  narrow ? "min-h-13 py-1.5" : "min-h-11 py-1",
                )}
                onClick={() => toggle(entry)}
              >
                <PickMark on={isPicked(entry)} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <ClassName entry={entry} />
                  <span className="truncate font-mono text-xs font-normal text-muted-foreground">
                    {exact
                      ? [
                          `${dayDateLabel(entry.meeting.date!)} ${timeRangeLabel(entry.meeting)}`,
                          entry.meeting.location,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : `${dayName(entry.meeting.day)} ${formatTime(entry.meeting.startTime)}`}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-sm bg-accent px-1.5 font-mono text-xs leading-6 font-normal",
                    isPast(entry.meeting.date!, today) && "text-muted-foreground line-through",
                  )}
                >
                  {exact ? formatTime(entry.meeting.startTime) : dayDateLabel(entry.meeting.date!)}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={cn("text-muted-foreground", narrow && "size-11")}
                aria-label={m.mention_other_date()}
                title={m.mention_other_date()}
                onClick={() => setShown(mentionLabel(entry.subject))}
              >
                <CalendarDays />
              </Button>
            </div>
          ))}
        </div>
      )}
      {series.length > 0 && <p className="text-xs text-muted-foreground">{m.mention_hint()}</p>}
      {bar}
    </>
  );
}

function DatesStep({
  dates,
  today,
  narrow,
  noted,
  isPicked,
  onBack,
  onToggle,
  onPickAll,
}: {
  dates: readonly Entry[];
  today: Date;
  narrow: boolean;
  noted: (entry: Entry) => boolean;
  isPicked: (entry: Entry) => boolean;
  onBack: () => void;
  onToggle: (entry: Entry) => void;
  onPickAll: (on: boolean) => void;
}) {
  const entry = dates[0];
  const month = new Intl.DateTimeFormat(getLocale(), { month: "short" });
  const day = new Intl.DateTimeFormat(getLocale(), { day: "numeric" });
  const dot = getLocale() === "de" ? "." : "";
  const next = dates.find(({ meeting }) => !isPast(meeting.date!, today));
  const allPicked = dates.every(isPicked);
  const timed = severalADay(dates);
  const times = [
    ...new Set(
      dates.map(({ meeting }) => `${dayName(meeting.day)} ${formatTime(meeting.startTime)}`),
    ),
  ];
  const months: { name: string; dates: Entry[] }[] = [];
  for (const one of dates) {
    const name = month.format(parseISO(one.meeting.date!));
    if (months.at(-1)?.name === name) months.at(-1)!.dates.push(one);
    else months.push({ name, dates: [one] });
  }

  return (
    <>
      <div className="-ml-2 flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className={cn(narrow && "size-11")}
          aria-label={m.panel_back()}
          onClick={onBack}
        >
          <ChevronLeft />
        </Button>
        <KindDot entry={entry} />
        <span className="flex min-w-0 flex-1 flex-col">
          <ClassName entry={entry} />
          <span className="truncate font-mono text-xs text-muted-foreground">
            {[...times, m.mention_dates({ count: dates.length })].join(" · ")}
          </span>
        </span>
      </div>
      <Button
        variant="ghost"
        className={cn("-mx-2 justify-start gap-2.5 px-2", narrow && "h-11")}
        aria-pressed={allPicked}
        onClick={() => onPickAll(!allPicked)}
      >
        <PickMark on={allPicked} />
        {m.mention_all()}
      </Button>
      <div className="flex flex-col gap-1.5">
        {months.map(({ name, dates: inMonth }) => (
          <div key={name + inMonth[0].meeting.date} className="flex items-center gap-2">
            <span className="w-9 shrink-0 font-mono text-xs text-muted-foreground">{name}</span>
            <div className="grid flex-1 grid-cols-5 gap-1">
              {inMonth.map((one) => {
                const past = isPast(one.meeting.date!, today);
                const isNext = one === next;
                const inNotes = noted(one);
                const on = isPicked(one);
                return (
                  <Button
                    key={pickKey(one)}
                    variant="ghost"
                    aria-pressed={on}
                    className={cn(
                      "relative px-0 font-mono font-normal",
                      timed && "flex-col gap-0 leading-tight",
                      narrow || timed ? "h-11" : "h-8",
                      past && "text-muted-foreground",
                      isNext && "ring-[1.5px] ring-foreground ring-inset",
                      !past && !isNext && "bg-accent",
                      on &&
                        "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                    )}
                    aria-label={[
                      `${dayDateLabel(one.meeting.date!)} ${formatTime(one.meeting.startTime)}`,
                      past ? m.mention_past() : null,
                      isNext ? m.mention_next_date() : null,
                      inNotes ? m.mention_noted() : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    onClick={() => onToggle(one)}
                  >
                    {day.format(parseISO(one.meeting.date!)) + dot}
                    {timed && <span className="text-xs">{formatTime(one.meeting.startTime)}</span>}
                    {/* A line of its own (user decision): `line-through` vanished in grey, two-digit
                        numbers. */}
                    {past && (
                      <span
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute inset-x-[22%] h-[1.5px] -translate-y-1/2 bg-current",
                          timed ? "top-[32%]" : "top-1/2",
                        )}
                      />
                    )}
                    {inNotes && (
                      <StickyNote
                        aria-hidden
                        className="pointer-events-none absolute top-1 right-1 size-2.5!"
                      />
                    )}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// Alone at the row's start: a dot in the kind's colour beside it read as a second box.
function PickMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
        on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/60",
      )}
    >
      {on && <Check className="size-3!" strokeWidth={3} />}
    </span>
  );
}

function ClassName({ entry }: { entry: Entry }) {
  return (
    <span className="wrap-anywhere whitespace-normal">
      <b className="font-semibold">{entry.subject.name}</b>{" "}
      <span className="font-normal">{entry.subject.kind.join(", ")}</span>
      {entry.subject.group && (
        <span className="font-normal text-muted-foreground">
          {"\u00a0"}
          {groupName(entry.subject.group)}
        </span>
      )}
    </span>
  );
}

function KindDot({ entry }: { entry: Entry }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-[3px] border", kindClass(entry.subject.kind))}
    />
  );
}
