import { use, useRef, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import {
  ChevronRight,
  Clock,
  Copy,
  EyeOff,
  Hand,
  Info,
  Layers,
  MapPin,
  NotebookPen,
  Pencil,
  StickyNote,
  User,
} from "lucide-react";
import { cn } from "cn";
import type { SubjectInformation } from "@/lib/primitives/meta";
import { groupName } from "@/lib/primitives/group";
import { Day, minutesOf } from "@/lib/primitives/subject";
import { isoDay } from "@/lib/primitives/week";
import { m } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { FIRST_HOUR, LAST_HOUR, type Entry } from "@/lib/layout";
import { closingPopupMayMoveFocus } from "@/lib/focus";
import { KIND_CLASS, kindClass } from "@/lib/kinds";
import { plainText, type Mention } from "@/lib/mentions";
import {
  dateLabel,
  dayName,
  firstPart,
  kindName,
  programIn,
  repeatName,
  rhythmShort,
  rhythmShortest,
  slotLabel,
  subjectName,
  timeRangeLabel,
} from "@/lib/subjects";
import { buildingLinks, subjectInfoOf } from "@/lib/primitives/overrides";
import { OverridesContext } from "@/components/OverridesContext";
import { useNow } from "@/hooks/useNow";

// Minutes of the day; `null` in the `other` column, which has no hours.
export type BlockPlace = { lane: number; lanes: number; start: number; end: number } | null;

function placeStyle(place: NonNullable<BlockPlace>): CSSProperties {
  const total = (LAST_HOUR - FIRST_HOUR) * 60;
  const start = place.start - FIRST_HOUR * 60;
  const length = Math.max(place.end - place.start, 15);
  const share = 100 / place.lanes;
  return {
    top: `calc(${(start / total) * 100}% + 1px)`,
    height: `calc(${(length / total) * 100}% - 2px)`,
    left: `calc(${place.lane * share}% + ${place.lane === 0 ? 2 : 1}px)`,
    right: `calc(${(place.lanes - place.lane - 1) * share}% + ${place.lane === place.lanes - 1 ? 2 : 1}px)`,
  };
}

const BLOCK_SELECTOR = "[data-subject-block]";

// CSS only: what a block costs multiplies by hundreds.
const BLOCK_MOTION =
  "animate-in fade-in-0 zoom-in-95 animation-duration-400 duration-200 ease-out transition-[opacity,box-shadow,scale,filter] hover:brightness-[0.97] active:scale-[0.97] dark:hover:brightness-125";

const TAP_MAX_PX = 10;

const isWriting = () => document.activeElement?.matches("textarea") === true;

// `py-1`, the border and the 2px off the hour lines, without the text's lines:
// keep in step with the block's classes.
export const BLOCK_PADDING = "0.5rem + 4px";

export type Point = { x: number; y: number };

export type Press = (point: Point, block: HTMLElement, keyboard: boolean) => void;

function usePress(onPress: Press) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const pressBeside = (block: HTMLElement) => {
    const box = block.getBoundingClientRect();
    onPress({ x: box.right, y: box.top }, block, true);
  };
  return {
    role: "button",
    tabIndex: 0,
    "aria-haspopup": "dialog" as const,
    "data-subject-block": "",
    onPointerDown: (event: React.PointerEvent) => {
      down.current = { x: event.clientX, y: event.clientY };
    },
    // Focus leaving a popup the keys opened would close it ("focus-out") before
    // the click can toggle it.
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      const from = down.current;
      down.current = null;
      if (
        from &&
        (Math.abs(event.clientX - from.x) > TAP_MAX_PX ||
          Math.abs(event.clientY - from.y) > TAP_MAX_PX)
      ) {
        return;
      }
      // `detail` 0: a click without a pointer, as assistive technology sends
      // it.
      if (event.detail === 0) pressBeside(event.currentTarget);
      else onPress({ x: event.clientX, y: event.clientY }, event.currentTarget, false);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pressBeside(event.currentTarget);
    },
  };
}

function kindsLine(entry: Entry): string {
  const kinds = entry.subject.kind.join(", ");
  return entry.subject.group ? `${kinds} · ${groupName(entry.subject.group)}` : kinds;
}

// The block's padding is part of the line.
const EXTRA_LINE =
  "@container flex h-4 w-[calc(100%+1rem)] shrink-0 flex-wrap justify-center gap-x-2 overflow-hidden whitespace-nowrap";

// How many lines are left under the group only the browser knows: a `size` container
// asks it, no block is measured. 0.97: at the hour floor the lines fit to the pixel.
const ONE_LINE_FITS = "opacity-0 [@container(min-height:0.97rem)]:opacity-100";
const TWO_LINES_FIT = {
  apart: "hidden [@container(min-height:1.97rem)]:contents",
  shared: "[@container(min-height:1.97rem)]:hidden",
};

// Runs into the padding.
const NAME = "w-[calc(100%+1rem)] shrink-0 font-semibold text-foreground";

// The mark gives up its margins, then a little of its size, before a word is cut.
const NOTE_MARK = "h-3 w-4.5 min-w-2.5 text-block-kind";
const BESIDE_NOTE = "max-w-[calc(100%-0.625rem)] shrink-99";

// Only the first line stands beside the mark, the others run on under it.
const UNDER_NOTE = "w-[calc(100%+0.625rem)]";

// The float's percentage keeps it out of the name's own width; a first word too
// wide to stand beside it would go under it. The outer span is for Safari: right
// inside `line-clamp` a float is a box of its own there.
function wrapUnderNote(name: string, first: string) {
  return (
    <span>
      <span className="float-right h-4 w-[min(100%,0.625rem)]" />
      <span className="inline-block max-w-[calc(100%-0.625rem)] overflow-hidden align-top text-ellipsis">
        {first}
      </span>
      {name.slice(first.length)}
    </span>
  );
}

function nameLine(name: ReactNode, noted: boolean, key?: string) {
  return (
    <span key={key} className={cn(NAME, "flex")}>
      {noted && <span className="w-4.5 min-w-0 shrink-9999999" />}
      <span className={cn("grow", noted ? BESIDE_NOTE : "max-w-full")}>{name}</span>
      {noted && <StickyNote aria-hidden className={NOTE_MARK} />}
    </span>
  );
}

// From the width of the longest full text on, in either language.
const UNCLEAR_FITS = { full: "@[5.5rem]:not-sr-only", short: "@[5.5rem]:hidden" };
const RHYTHM_FITS = { full: "@[4.75rem]:not-sr-only", short: "@[4.75rem]:hidden" };

// Never cut: a block too narrow says it in one word.
function Abbreviated({
  full,
  short,
  from,
  className,
}: {
  full: string;
  short: string;
  from: { full: string; short: string };
  className: string;
}) {
  if (full === short) return <span className={className}>{full}</span>;
  return (
    <span className={className}>
      <span className={cn("sr-only", from.full)}>{full}</span>
      <span aria-hidden className={from.short}>
        {short}
      </span>
    </span>
  );
}

type Props = {
  entry: Entry;
  place: BlockPlace;
  rows?: number;
  general: boolean;
  brief: boolean;
  unclear?: boolean;
  dimmed?: boolean;
  related?: boolean;
  expanded: boolean;
  noted?: boolean;
  flashing?: boolean;
  onPress: Press;
};

export function SubjectBlock({
  entry,
  place,
  rows = Infinity,
  general,
  brief,
  unclear = false,
  dimmed = false,
  related = false,
  expanded,
  noted = false,
  flashing = false,
  onPress,
}: Props) {
  const { subject, meeting, dates } = entry;
  const press = usePress(onPress);
  // The group keeps a line of its own.
  const lines = place ? Math.max(1, rows - 1) : Infinity;
  const first = noted && lines > 1 ? firstPart(subject.name) : null;
  const datesLabel =
    dates.length === 1
      ? dateLabel(dates[0])
      : dates.length > 1
        ? m.slot_dates({ count: dates.length })
        : null;
  const when =
    place === null
      ? [
          datesLabel === null && meeting.day !== Day.other ? dayName(meeting.day) : datesLabel,
          timeRangeLabel(meeting),
        ].filter((part) => part !== null)
      : null;
  const rhythm = general ? rhythmShort(subject.repeat) : null;
  const extra = unclear ? (
    <Abbreviated
      full={m.badge_sh_unclear()}
      short={m.badge_sh_unclear_short()}
      from={UNCLEAR_FITS}
      className="text-warning"
    />
  ) : (
    rhythm && (
      <Abbreviated
        full={rhythm}
        short={rhythmShortest(subject.repeat) ?? rhythm}
        from={RHYTHM_FITS}
        className="text-muted-foreground"
      />
    )
  );
  const room = meeting.location && (
    <span className="font-mono whitespace-nowrap text-block-room">{meeting.location}</span>
  );
  const extraLine = extra && <span className={EXTRA_LINE}>{extra}</span>;
  // Its timetable, too: nothing visible names it.
  const spoken = [
    place === null ? null : (datesLabel ?? dayName(meeting.day)),
    place === null ? null : timeRangeLabel(meeting),
    entry.timetableName,
    noted ? m.block_noted() : null,
  ]
    .filter((part) => part !== null)
    .join(", ");

  return (
    <div
      {...press}
      data-subject-block={subject.name}
      aria-expanded={expanded}
      data-flash={flashing ? "" : undefined}
      // Every line is centred and the room never cut (user decisions): a wider one runs
      // out evenly on both sides. `clip`, not `hidden`, which would turn
      // `overflow-x: visible` into `auto`.
      className={cn(
        "flex cursor-pointer flex-col items-center overflow-x-visible overflow-y-clip rounded-sm border px-2 py-1 text-center text-xs leading-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        BLOCK_MOTION,
        kindClass(subject.kind),
        place ? "pointer-events-auto absolute z-[2]" : "relative shrink-0",
        dimmed && "opacity-30",
        related && "ring-1 ring-foreground/40",
        expanded && "outline-2 -outline-offset-1 outline-foreground",
        flashing && "z-[3] ring-2 ring-foreground motion-safe:animate-pulse",
      )}
      style={place ? placeStyle(place) : undefined}
    >
      {nameLine(
        <span
          className={cn(
            "block overflow-hidden text-ellipsis",
            place && "line-clamp-(--lines)",
            first && UNDER_NOTE,
          )}
          style={place ? ({ "--lines": lines } as CSSProperties) : undefined}
        >
          {first ? wrapUnderNote(subject.name, first) : subject.name}
        </span>,
        noted,
      )}
      {/* Runs into the padding; only the kinds give way. */}
      <span className="flex max-w-[calc(100%+0.75rem)] shrink-0 text-block-kind">
        <span className="truncate">{subject.kind.join(", ")}</span>
        {subject.group && (
          <span className="shrink-0 whitespace-pre"> · {groupName(subject.group)}</span>
        )}
      </span>
      {place === null && (
        <>
          {!brief && unclear && extraLine}
          {/* Never cut, they say when: a line each where one does not hold both. */}
          {!brief && when && (
            <span className="flex shrink-0 flex-wrap justify-center gap-x-2 font-mono text-block-room">
              {when.map((part) => (
                <span key={part} className="whitespace-nowrap">
                  {part}
                </span>
              ))}
            </span>
          )}
          {!brief && room}
          {!brief && !unclear && extraLine}
        </>
      )}
      {/* What name and group leave: a line each for room and rhythm, else one for both,
          where the room goes if it does not fit. */}
      {place && !brief && (room || extra) && (
        <span className="flex min-h-0 w-full flex-1 flex-col items-center [container-type:size]">
          {room && extra ? (
            <>
              <span className={TWO_LINES_FIT.apart}>
                {unclear && extraLine}
                {room}
                {!unclear && extraLine}
              </span>
              {/* One line high and wrapping: a room without space wraps out of sight. */}
              <span className={cn(EXTRA_LINE, ONE_LINE_FITS, TWO_LINES_FIT.shared)}>
                {extra}
                {room}
              </span>
            </>
          ) : room ? (
            <span className={ONE_LINE_FITS}>{room}</span>
          ) : (
            <span className={cn(EXTRA_LINE, ONE_LINE_FITS)}>{extra}</span>
          )}
        </span>
      )}
      <span className="sr-only">{spoken}</span>
    </div>
  );
}

const timeOf = (minutes: number) => ({ hour: Math.floor(minutes / 60), minute: minutes % 60 });

export function CollectedBlock({
  entries,
  place,
  rows,
  dimmed,
  expanded,
  noted = false,
  flashing = false,
  onPress,
}: {
  entries: Entry[];
  place: NonNullable<BlockPlace>;
  rows: number;
  dimmed: boolean;
  expanded: boolean;
  noted?: boolean;
  flashing?: boolean;
  onPress: Press;
}) {
  const press = usePress(onPress);
  const kinds = [...new Set(entries.flatMap((entry) => entry.subject.kind))].join(", ");
  const room = Math.max(1, rows - 1);
  const shown = entries.length <= room ? entries : entries.slice(0, Math.max(0, room - 1));
  const more = entries.length - shown.length;
  const time = timeRangeLabel({ startTime: timeOf(place.start), endTime: timeOf(place.end) });
  const spoken = m.grid_collected({
    when: `${dayName(entries[0].meeting.day)}, ${time}`,
    subjects: entries.map((entry) => entry.subject.name).join(", "),
  });
  return (
    <div
      {...press}
      aria-expanded={expanded}
      aria-label={noted ? `${spoken}, ${m.block_noted()}` : spoken}
      data-flash={flashing ? "" : undefined}
      className={cn(
        "pointer-events-auto absolute z-[2] flex cursor-pointer flex-col items-center overflow-hidden rounded-sm border border-dashed border-muted-foreground/50 bg-surface px-2 py-1 text-center text-xs leading-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        BLOCK_MOTION,
        dimmed && "opacity-30",
        expanded && "outline-2 -outline-offset-1 outline-foreground",
        flashing && "z-[3] ring-2 ring-foreground motion-safe:animate-pulse",
      )}
      style={placeStyle(place)}
    >
      {shown.map((entry, i) =>
        nameLine(
          <span className="block truncate">{entry.subject.name}</span>,
          noted && i === 0,
          entry.key,
        ),
      )}
      {more > 0 && nameLine(`+${more}`, noted && shown.length === 0)}
      {more === 0 && <span className="max-w-full truncate text-block-kind">{kinds}</span>}
    </div>
  );
}

export type Popup = { kind: "details"; entry: Entry } | { kind: "list"; entries: Entry[] } | null;

export type DetailActions = {
  locked: boolean;
  onDisable: (entry: Entry) => void;
  onEdit: (entry: Entry) => void;
  onCopy: (entry: Entry) => void;
  onJump: (entry: Entry) => void;
  onInfo?: (info: SubjectInformation) => void;
  mentionsOf?: (entry: Entry) => Mention[];
  onOpenNote?: (start: number) => void;
  onMention?: (entry: Entry) => void;
};

type PopupProps = {
  open: boolean;
  label: string;
  anchor: ComponentProps<typeof PopoverContent>["anchor"];
  block: HTMLElement | null;
  keyboard: boolean;
  turned: boolean;
  stay?: boolean;
  finalFocus: () => HTMLElement | boolean | null;
  onClose: () => void;
  children: ReactNode;
};

export function SubjectPopup({
  open,
  label,
  anchor,
  block,
  keyboard,
  turned,
  stay = false,
  finalFocus,
  onClose,
  children,
}: PopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (next) return;
        const target = details.event?.target;
        if (
          details.reason === "outside-press" &&
          target instanceof Element &&
          target.closest(BLOCK_SELECTOR)
        ) {
          return;
        }
        onClose();
      }}
    >
      <PopoverContent
        ref={popupRef}
        aria-label={label}
        anchor={anchor}
        align="start"
        side="right"
        sideOffset={8}
        className="relative max-h-(--available-height) w-80 gap-0 overflow-y-auto p-4"
        // Opened by a pointer it leaves the focus where it is. Shown anew on a turned
        // screen it takes it, only not from the notes being typed.
        initialFocus={() => (turned ? !isWriting() && popupRef.current : keyboard)}
        finalFocus={() => {
          if (stay || !closingPopupMayMoveFocus(popupRef.current)) return false;
          const target = finalFocus();
          return target === true ? block : target;
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function CollectedList({
  entries,
  noted,
  onPick,
}: {
  entries: Entry[];
  noted?: ReadonlySet<string>;
  onPick: (entry: Entry) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">{m.grid_collected_title()}</h2>
      <div className="-mx-2 flex flex-col">
        {entries.map((entry) => (
          <Button
            key={entry.key}
            variant="ghost"
            className="h-auto justify-start gap-3 px-2 py-1.5 text-left wrap-anywhere whitespace-normal"
            onClick={() => onPick(entry)}
          >
            <span
              aria-hidden
              className={cn("size-3 shrink-0 rounded-sm border", kindClass(entry.subject.kind))}
            />
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{entry.subject.name}</span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {kindsLine(entry)} · {timeRangeLabel(entry.meeting)}
              </span>
            </span>
            {noted?.has(entry.key) && (
              <StickyNote
                role="img"
                aria-label={m.block_noted()}
                className="ml-auto text-muted-foreground"
              />
            )}
          </Button>
        ))}
      </div>
    </div>
  );
}

function runningNow({ meeting }: Entry, now: Date): boolean {
  const today = meeting.date === isoDay(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  return today && minutes >= minutesOf(meeting.startTime) && minutes < minutesOf(meeting.endTime);
}

const LINK = "underline underline-offset-4 hover:text-foreground";

// Names no timetable (user decision).
export function SubjectDetails({
  entry,
  general,
  unclear,
  actions,
  onClose,
}: {
  entry: Entry;
  general: boolean;
  unclear: boolean;
  actions: DetailActions;
  onClose: (stay?: boolean) => void;
}) {
  const { subject, meeting, dates } = entry;
  const now = useNow();
  const repeat = repeatName(subject.repeat);
  const overrides = use(OverridesContext);
  const fullName = subjectName(subject.name, subject.degreeProgram, overrides.degrees);
  const program = programIn(overrides.degrees, subject.degreeProgram);
  const info = subjectInfoOf(subject.name, program, overrides.degrees);
  const links = buildingLinks(meeting.location, overrides.locations);
  // General does not say whether it meets this week.
  const running = !general && runningNow(entry, now);
  const status = [repeat, running ? m.details_running() : null].filter(Boolean).join(" · ");
  // `stay`: back on the block the focus would take the keys meant for the notes.
  const act =
    (run: () => void, stay = false) =>
    () => {
      onClose(stay);
      run();
    };
  const mentions = actions.mentionsOf?.(entry) ?? [];
  // On a locked profile, too: the notes are no part of it.
  const canMention = meeting.date !== null && !general && actions.onMention !== undefined;

  return (
    <div className="flex flex-col gap-4 text-sm wrap-break-word">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[...new Set(subject.kind)].map((kind) => (
            <span
              key={kind}
              className={cn(
                "inline-flex h-5 items-center rounded-sm border px-1.5 text-xs",
                KIND_CLASS[kind],
              )}
            >
              {kindName(kind)}
            </span>
          ))}
          {subject.group && (
            <span className="inline-flex h-5 items-center rounded-sm bg-secondary px-1.5 text-xs">
              {m.subject_group({ group: groupName(subject.group) })}
            </span>
          )}
        </div>
        <div className="flex flex-col">
          <h2 className="text-base leading-6 font-semibold">{fullName}</h2>
          {fullName !== subject.name && (
            <span className="font-mono text-xs text-muted-foreground">{subject.name}</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Row icon={<Clock />}>
          <span className="font-mono">
            {dates.length > 0
              ? `${dates.map(dateLabel).join(", ")} ${timeRangeLabel(meeting)}`
              : slotLabel(meeting)}
          </span>
          {status && <small className="block text-xs text-muted-foreground">{status}</small>}
          {unclear && <small className="block text-xs text-warning">{m.badge_sh_unclear()}</small>}
        </Row>
        {meeting.professor && <Row icon={<User />}>{meeting.professor}</Row>}
        {meeting.location && (
          <Row icon={<MapPin />}>
            <span>
              <span className="font-mono">{meeting.location}</span>
              {links?.name && ` · ${links.name}`}
            </span>
            {(links?.mapsUrl || links?.siteUrl) && (
              <span className="flex gap-3">
                {links.mapsUrl && (
                  <a
                    href={links.mapsUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={LINK}
                  >
                    {m.location_maps()}
                  </a>
                )}
                {links.siteUrl && (
                  <a
                    href={links.siteUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={LINK}
                  >
                    {m.location_site()}
                  </a>
                )}
              </span>
            )}
          </Row>
        )}
        {mentions.length > 0 && actions.onOpenNote && (
          <Row icon={<StickyNote />}>
            <span className="text-xs text-muted-foreground">{m.details_notes()}</span>
            <div className="-mx-2 flex flex-col">
              {mentions.map((mention) => {
                const done = mention.line.task?.done === true;
                return (
                  <Button
                    key={mention.start}
                    variant="ghost"
                    className="h-auto min-h-9 justify-start gap-2 px-2 py-1 text-left whitespace-normal"
                    onClick={act(() => actions.onOpenNote?.(mention.line.start), true)}
                  >
                    {mention.line.task && (
                      <span
                        aria-hidden
                        className={cn(
                          "size-3.5 shrink-0 rounded-[4px] border",
                          done ? "border-primary bg-primary" : "border-muted-foreground",
                        )}
                      />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cn(
                          "truncate font-normal",
                          done && "text-muted-foreground line-through",
                        )}
                      >
                        {plainText(mention.line.pieces, mention.start)}
                      </span>
                      {mention.heading && (
                        <small className="truncate text-xs font-normal text-muted-foreground">
                          {mention.heading}
                        </small>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center text-xs">
                      {m.details_to_note()}
                      <ChevronRight />
                    </span>
                  </Button>
                );
              })}
            </div>
          </Row>
        )}
        {subject.onDemand && (
          <Row icon={<Hand />}>
            {m.subject_on_demand()}
            <small className="block text-xs text-muted-foreground">
              {m.subject_on_demand_hint()}
            </small>
          </Row>
        )}
        {subject.note && <Row icon={<StickyNote />}>{subject.note}</Row>}
        {info && actions.onInfo && (
          <Row icon={<Info />}>
            <button
              type="button"
              className={cn(LINK, "text-left")}
              onClick={act(() => actions.onInfo?.(info))}
            >
              {m.details_module()}
            </button>
          </Row>
        )}
      </div>

      <div className="-mx-2 flex flex-col border-t pt-2">
        {canMention && mentions.length === 0 && (
          <Action icon={<NotebookPen />} onClick={act(() => actions.onMention?.(entry), true)}>
            {m.details_mention()}
          </Action>
        )}
        {!actions.locked && (
          <>
            <Action icon={<EyeOff />} onClick={act(() => actions.onDisable(entry))}>
              {m.details_disable()}
            </Action>
            <Action icon={<Pencil />} onClick={act(() => actions.onEdit(entry))}>
              {m.details_edit()}
            </Action>
            <Action icon={<Copy />} onClick={act(() => actions.onCopy(entry))}>
              {m.details_copy()}
            </Action>
          </>
        )}
        <Action icon={<Layers />} onClick={act(() => actions.onJump(entry))}>
          {m.details_show_group()}
        </Action>
      </div>
    </div>
  );
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-5 shrink-0 items-center text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

function Action({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button variant="ghost" className="h-9 justify-start gap-3 px-2" onClick={onClick}>
      {icon}
      {children}
    </Button>
  );
}
