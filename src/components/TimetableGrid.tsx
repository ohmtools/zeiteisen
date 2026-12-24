import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type Touch,
  type TouchList,
} from "react";
import { cn } from "cn";
import { getLocale, localized, m } from "@/i18n";
import {
  BLOCK_PADDING,
  CollectedBlock,
  CollectedList,
  SubjectBlock,
  SubjectDetails,
  SubjectPopup,
  type DetailActions,
  type Point,
  type Popup,
  type Press,
} from "@/components/SubjectBlock";
import { lazyDeferred } from "@/components/lazyDeferred";
import { useTriggerInSight } from "@/components/ohmtools/phone-drawer";
import { NowLine } from "@/components/NowLine";
import { useSlideOnChange } from "@/hooks/useSlideOnChange";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { GlobalEvent } from "@/lib/primitives/meta";
import { Day, minutesOf } from "@/lib/primitives/subject";
import { DAYS, isUnclearRepeat, type WeekEvents } from "@/lib/primitives/week";
import { allDaySegments, type AllDaySegment } from "@/lib/allday";
import {
  byDay,
  FIRST_HOUR,
  fitDay,
  LAST_HOUR,
  stillShown,
  WEEKDAYS,
  type Entry,
} from "@/lib/layout";
import { isHighlighted, type Highlight } from "@/lib/link";
import type { Step } from "@/lib/ohmtools/steps";
import { reducedMotion, slideIn } from "@/lib/ohmtools/motion";
import { focusAfter } from "@/lib/ohmtools/page-focus";
import { useBack, useInTurn, useOpening } from "@/lib/ohmtools/use-back";
import { firstAxis, swipeDirection, swipeStep } from "@/lib/swipe";
import { dateOf, dayName as dayLabel, shortDate } from "@/lib/subjects";

const DetailsSheet = lazyDeferred((d) => d.DetailsSheet);

export type WeekView = WeekEvents & {
  today: Day | null;
  start: Date;
};

// React passes on the touches in its portals (the details' drawer), too, and a thumb
// resting on the bar below must not block a swipe.
function onGrid(list: TouchList, root: HTMLElement | null): Touch[] {
  return Array.from(list).filter((touch) => root?.contains(touch.target as Node) ?? false);
}

function blockNameAt(target: EventTarget): string | null {
  const block =
    target instanceof Element ? target.closest<HTMLElement>("[data-subject-block]") : null;
  return block?.dataset.subjectBlock || null;
}

// The general view's tab comes second, so it slides in as after every week.
const AFTER_EVERY_WEEK = Number.MAX_SAFE_INTEGER / 2;

function pageOf(week: WeekView | null, narrow: boolean, day: Day): number {
  const base = week ? week.start.getTime() : AFTER_EVERY_WEEK;
  return narrow ? base + DAYS.indexOf(day) : base;
}

// The pressed point; the block itself once the screen has another size, which moves them apart.
function anchorAt({ x, y }: Point, block: HTMLElement) {
  const { innerWidth: width, innerHeight: height } = window;
  return {
    contextElement: block,
    getBoundingClientRect: () => {
      const resized = window.innerWidth !== width || window.innerHeight !== height;
      if (resized && block.isConnected) return block.getBoundingClientRect();
      return new DOMRect(Math.min(x, window.innerWidth), Math.min(y, window.innerHeight), 0, 0);
    },
  };
}

const HOURS = LAST_HOUR - FIRST_HOUR;
const HOUR_LINES = {
  backgroundImage: `repeating-linear-gradient(to bottom, var(--grid) 0 1px, transparent 1px calc(100% / ${HOURS}))`,
};

type Props = {
  entries: Entry[];
  shortest: number;
  week: WeekView | null;
  step: Step;
  short: boolean;
  overlay?: ReactNode;
  highlight?: Highlight | null;
  actions: DetailActions;
  selectedDay: Day;
  onSelectDay: (day: Day) => void;
  onSwipeWeek?: (direction: -1 | 1, day?: Day) => void;
  noted?: ReadonlySet<string>;
  flash?: { keys: ReadonlySet<string>; nonce: number } | null;
};

export function TimetableGrid({
  entries,
  shortest,
  week,
  step,
  short,
  overlay,
  highlight = null,
  actions,
  selectedDay,
  onSelectDay,
  onSwipeWeek,
  noted,
  flash = null,
}: Props) {
  const general = week === null;
  const narrow = step === "narrow";
  const brief = short;
  const swipeStart = useRef<{
    id: number | "pen";
    x: number;
    y: number;
    sideways: boolean;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Labels and contents only, never the hour lines, one column after the other.
  useSlideOnChange(pageOf(week, narrow, selectedDay), (direction) => {
    for (const element of rootRef.current?.querySelectorAll<HTMLElement>("[data-slide]") ?? []) {
      slideIn(element, direction, { delay: Number(element.dataset.slide) * 24 });
    }
  });
  const flashNonce = flash?.nonce;
  useEffect(() => {
    if (flashNonce === undefined) return;
    const frame = requestAnimationFrame(() =>
      rootRef.current
        ?.querySelector("[data-flash]")
        ?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [flashNonce]);
  // Every block of the same name gets a faint ring, nothing is dimmed (user decision).
  // Heard on the grid: a block that goes under a resting mouse sends no "leave".
  const [hovered, setHovered] = useState<string | null>(null);
  // The grid itself, not its scroll box: under the hour floor it is taller.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, rem: 16 });
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      }),
    );
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  // One popup for the whole grid: a Base UI root per block was most of the first
  // render of a full one. `open` turns false first, the content stays for the closing
  // animation.
  const [popup, setPopup] = useState<{
    opened: Entry[];
    open: boolean;
    anchor: ReturnType<typeof anchorAt>;
    block: HTMLElement;
    keyboard: boolean;
    stay?: boolean;
  } | null>(null);
  const stillThere = popup ? stillShown(popup.opened, entries) : [];
  // Closed for good, or it would come back by itself with an undo.
  if (popup?.open && stillThere.length === 0) setPopup({ ...popup, open: false });
  const popupEntries = stillThere.length > 0 ? stillThere : (popup?.opened ?? []);
  const content: Popup =
    popupEntries.length === 0
      ? null
      : popup!.opened.length === 1
        ? { kind: "details", entry: popupEntries[0] }
        : { kind: "list", entries: popupEntries };
  const closePopup = (stay = false) =>
    setPopup((shown) => shown && { ...shown, open: false, stay });
  const openKey = popup?.open ? keyOf(popup.opened) : null;
  const press =
    (pressed: Entry[]): Press =>
    (point, block, keyboard) =>
      setPopup((shown) =>
        shown?.open && keyOf(shown.opened) === keyOf(pressed)
          ? { ...shown, open: false }
          : { opened: pressed, open: true, anchor: anchorAt(point, block), block, keyboard },
      );

  const { grid, list } = byDay(entries);
  const columns = narrow ? (selectedDay === Day.other ? [] : [selectedDay]) : WEEKDAYS;
  const showOther = !narrow || selectedDay === Day.other;
  const hourColumn = narrow ? "3rem" : "3.5rem";
  const template = narrow
    ? selectedDay === Day.other
      ? "minmax(0, 1fr)"
      : `${hourColumn} minmax(0, 1fr)`
    : `${hourColumn} repeat(6, minmax(0, 1fr))`;
  const columnWidth = narrow
    ? size.width - (selectedDay === Day.other ? 0 : 48)
    : (size.width - 56) / 6;
  const hourPx = size.height / HOURS;
  const unclear = (entry: Entry) => week !== null && isUnclearRepeat(entry.subject.repeat);
  // Three lines of the shortest class stay whole, two on short screens. A fourth, which
  // one view alone has, does not count, or the hours would move between the views.
  const hourFloor = `max(1.5rem, (${brief ? 2 : 3} * 1rem + ${BLOCK_PADDING}) * ${60 / shortest})`;
  // 0.01: at the hour floor the lines fit to the pixel.
  const rowsOf = (minutes: number) =>
    Math.floor(((minutes / 60) * hourPx - size.rem / 2 - 4) / size.rem + 0.01);
  const dimmed = (entry: Entry) => highlight !== null && !isHighlighted(entry, highlight);
  const related = (entry: Entry) => hovered !== null && entry.subject.name === hovered;
  const sheet = narrow || short;
  // A turned screen shows an open panel anew: the details wait for it, or it would cover them.
  const detailsOpen = popup?.open === true;
  const opening = useOpening(detailsOpen);
  const inTurn = useInTurn(detailsOpen, opening, sheet ? (short ? "sheet" : "drawer") : "popover");
  useBack(detailsOpen, "popup", () => closePopup(), opening);
  const title = content?.kind === "list" ? m.grid_collected_title() : m.details_title();
  const block = popup?.block;
  useTriggerInSight(detailsOpen && !sheet && inTurn, opening, () => block ?? null);
  // Never the page, where the next Tab would start at the top.
  const finalFocus = () => {
    const next = focusAfter({ ...opening, focusBefore: block?.isConnected ? [block] : [] })();
    return next === true && !block?.isConnected ? rootRef.current : next;
  };
  const [allDay, setAllDay] = useState<{ segment: AllDaySegment; open: boolean } | null>(null);
  // Closed for good, or it would come back by itself with the next resize.
  if (!sheet && allDay?.open) setAllDay({ ...allDay, open: false });
  const closeAllDay = () => setAllDay((shown) => shown && { ...shown, open: false });

  const labels = Array.from({ length: HOURS + 1 }, (_, i) => FIRST_HOUR + i).filter(
    (hour) => !short || hour % 2 === 0,
  );

  const popupBody =
    content === null ? null : content.kind === "list" ? (
      <CollectedList
        entries={content.entries}
        noted={noted}
        onPick={(entry) => setPopup((shown) => shown && { ...shown, opened: [entry], open: true })}
      />
    ) : (
      <SubjectDetails
        entry={content.entry}
        general={general}
        unclear={unclear(content.entry)}
        actions={actions}
        onClose={closePopup}
      />
    );
  // While it closes, a press could reach the class that took the place of this one.
  const details = <div className={cn(!popup?.open && "pointer-events-none")}>{popupBody}</div>;

  const tracked = (list: TouchList) =>
    Array.from(list).find((touch) => touch.identifier === swipeStart.current?.id);
  const move = (x: number, y: number) => {
    const start = swipeStart.current;
    if (!start || start.sideways) return;
    const axis = firstAxis(x - start.x, y - start.y);
    if (axis === "y") swipeStart.current = null;
    if (axis === "x") swipeStart.current = { ...start, sideways: true };
  };
  const swipe = (x: number, y: number) => {
    move(x, y);
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start?.sideways) return;
    const direction = swipeDirection(x - start.x, y - start.y);
    if (direction === 0) return;
    // A press on a block is no outside press: a swipe that starts on one closes
    // the popup here.
    if (!narrow) {
      if (!onSwipeWeek) return;
      closePopup();
      closeAllDay();
      onSwipeWeek(direction);
      return;
    }
    const next = swipeStep(selectedDay, direction, onSwipeWeek !== undefined);
    if (!next) return;
    closePopup();
    closeAllDay();
    if (next.week === 0) onSelectDay(next.day);
    else onSwipeWeek?.(next.week, next.day);
  };

  // Touch events: iOS cancels the pointer once it takes a move for a scroll,
  // but still ends the touch. `touch-pan-y` leaves vertical moves to the
  // browser.
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="isolate flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden rounded-r-[10px] border border-l-0 outline-none"
      onTouchStart={(event) => {
        const root = rootRef.current;
        if (onGrid(event.changedTouches, root).length === 0) return;
        const touches = onGrid(event.touches, root);
        const touch = touches.length === 1 ? touches[0] : null;
        swipeStart.current = touch && {
          id: touch.identifier,
          x: touch.clientX,
          y: touch.clientY,
          sideways: false,
        };
      }}
      onTouchMove={(event) => {
        const touch = tracked(event.changedTouches);
        if (touch) move(touch.clientX, touch.clientY);
      }}
      onTouchEnd={(event) => {
        const touch = tracked(event.changedTouches);
        if (touch) swipe(touch.clientX, touch.clientY);
      }}
      onTouchCancel={() => {
        swipeStart.current = null;
      }}
      onPointerOver={(event) => {
        if (event.pointerType === "mouse") setHovered(blockNameAt(event.target));
      }}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={(event) => {
        // On Windows a pen sends no touch events; one that does has a touch down already.
        if (event.pointerType !== "pen" || typeof swipeStart.current?.id === "number") return;
        if (!rootRef.current?.contains(event.target as Node)) return;
        swipeStart.current = { id: "pen", x: event.clientX, y: event.clientY, sideways: false };
      }}
      onPointerMove={(event) => {
        if (swipeStart.current?.id === "pen") move(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if (swipeStart.current?.id === "pen") swipe(event.clientX, event.clientY);
      }}
      onPointerCancel={() => {
        if (swipeStart.current?.id === "pen") swipeStart.current = null;
      }}
    >
      <div
        className="grid shrink-0 overflow-hidden [scrollbar-gutter:stable]"
        style={{ gridTemplateColumns: template }}
      >
        {!narrow && (
          <>
            <div className="h-10 border-b" />
            {WEEKDAYS.map((day, i) => (
              <DayHead key={day} day={day} week={week} slide={i} />
            ))}
            <div className="flex h-10 items-center justify-center border-b border-l bg-surface px-1 text-sm font-medium text-muted-foreground @container">
              <span className="hidden truncate @[7rem]:inline">{m.grid_other()}</span>
              <span className="truncate @[7rem]:hidden">{m.grid_other_short()}</span>
            </div>
          </>
        )}
        <AllDayRow
          week={week}
          narrow={narrow}
          columns={narrow ? [selectedDay] : DAYS}
          onOpen={sheet ? (segment) => setAllDay({ segment, open: true }) : undefined}
        />
      </div>

      {/* `overflow-y-auto` alone scrolls x too while the days slide in, which ate the swipe. */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pt-3 pb-2 [scrollbar-gutter:stable]">
        <div
          ref={bodyRef}
          className="relative grid flex-1"
          style={{ gridTemplateColumns: template, minHeight: `calc(${HOURS} * ${hourFloor})` }}
        >
          {columns.length > 0 && (
            <div aria-hidden className="relative">
              {labels.map((hour) => (
                <span
                  key={hour}
                  className={cn(
                    "absolute right-2 font-mono text-xs leading-4 text-hour",
                    hour === LAST_HOUR ? "-translate-y-full" : "-translate-y-1/2",
                  )}
                  style={{ top: `${((hour - FIRST_HOUR) / HOURS) * 100}%` }}
                >
                  {String(hour).padStart(2, "0")}:00
                </span>
              ))}
            </div>
          )}

          {columns.map((day, i) => (
            <div key={day} className="relative border-l border-t-0" style={HOUR_LINES}>
              <div data-slide={i} className="absolute inset-0">
                {/* Listed dates still meet, above it. */}
                {week?.noLectures.has(day) && (
                  <div className="absolute inset-0 z-[1] flex justify-center bg-surface pt-6 text-xs text-muted-foreground">
                    {m.grid_no_lectures()}
                  </div>
                )}
                {fitDay(grid[day], columnWidth).map((shown) =>
                  shown.kind === "block" ? (
                    <SubjectBlock
                      key={shown.entry.key}
                      entry={shown.entry}
                      place={{
                        lane: shown.lane,
                        lanes: shown.lanes,
                        start: minutesOf(shown.entry.meeting.startTime),
                        end: minutesOf(shown.entry.meeting.endTime),
                      }}
                      rows={rowsOf(
                        minutesOf(shown.entry.meeting.endTime) -
                          minutesOf(shown.entry.meeting.startTime),
                      )}
                      general={general}
                      brief={brief}
                      unclear={unclear(shown.entry)}
                      dimmed={dimmed(shown.entry)}
                      related={related(shown.entry)}
                      expanded={openKey === shown.entry.key}
                      noted={noted?.has(shown.entry.key)}
                      flashing={flash?.keys.has(shown.entry.key)}
                      onPress={press([shown.entry])}
                    />
                  ) : (
                    <CollectedBlock
                      key={shown.key}
                      entries={shown.entries}
                      place={shown}
                      rows={rowsOf(shown.end - shown.start)}
                      dimmed={shown.entries.every(dimmed)}
                      expanded={openKey === shown.key}
                      noted={shown.entries.some((entry) => noted?.has(entry.key))}
                      flashing={shown.entries.some((entry) => flash?.keys.has(entry.key))}
                      onPress={press(shown.entries)}
                    />
                  ),
                )}
                {week?.today === day && <NowLine firstHour={FIRST_HOUR} lastHour={LAST_HOUR} />}
              </div>
            </div>
          ))}

          {showOther && (
            // Out of the row's flow: a long list never stretches the hours.
            <div className="relative -mt-3 -mb-2">
              <div
                className={cn(
                  "absolute inset-x-0 top-0 min-h-full bg-surface p-0.5",
                  !narrow && "border-l",
                )}
              >
                <div data-slide={columns.length} className="flex flex-col gap-0.5">
                  {list.map((entry) => (
                    <SubjectBlock
                      key={entry.key}
                      entry={entry}
                      place={null}
                      general={general}
                      brief={short}
                      unclear={unclear(entry)}
                      dimmed={dimmed(entry)}
                      related={related(entry)}
                      expanded={openKey === entry.key}
                      noted={noted?.has(entry.key)}
                      flashing={flash?.keys.has(entry.key)}
                      onPress={press([entry])}
                    />
                  ))}
                  {narrow && list.length === 0 && (
                    <span className="p-4 text-center text-sm text-muted-foreground">
                      {m.grid_other_empty()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {overlay && (
          // Lets swipes through.
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6 short:p-2">
            <div className="pointer-events-auto">{overlay}</div>
          </div>
        )}
      </div>

      {sheet ? (
        <Suspense fallback={null}>
          {inTurn && (
            <DetailsSheet
              open={detailsOpen}
              side={short ? "right" : "bottom"}
              title={title}
              finalFocus={finalFocus}
              onClose={() => closePopup()}
            >
              {details}
            </DetailsSheet>
          )}
          <DetailsSheet
            open={allDay?.open === true}
            side={short ? "right" : "bottom"}
            title={allDay ? allDayTitle(allDay.segment) : undefined}
            onClose={closeAllDay}
          >
            {allDay && <AllDayList segment={allDay.segment} />}
          </DetailsSheet>
        </Suspense>
      ) : (
        inTurn && (
          <SubjectPopup
            open={detailsOpen}
            label={title}
            anchor={popup?.anchor}
            block={popup?.block ?? null}
            keyboard={popup?.keyboard ?? false}
            turned={opening.turned}
            stay={popup?.stay === true}
            finalFocus={finalFocus}
            onClose={closePopup}
          >
            {details}
          </SubjectPopup>
        )
      )}
    </div>
  );
}

const keyOf = (entries: readonly Entry[]) => entries.map((entry) => entry.key).join("+");

function DayHead({ day, week, slide }: { day: Day; week: WeekView | null; slide: number }) {
  const today = week?.today === day;
  return (
    <div
      className={cn(
        "flex h-10 items-center justify-center border-b border-l text-sm font-medium whitespace-nowrap",
        today ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <span data-slide={slide} className="flex items-center gap-2">
        {dayLabel(day)}
        {week && (
          <span
            aria-current={today ? "date" : undefined}
            className={cn("font-mono", today && "rounded-sm bg-red px-1 text-red-foreground")}
          >
            {shortDate(dateOf(week.start, day), false)}
          </span>
        )}
      </span>
    </div>
  );
}

function eventRange(event: GlobalEvent): string {
  const format = new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "numeric" });
  const start = new Date(`${event.startDate}T00:00:00`);
  if (!event.endDate || event.endDate === event.startDate) return format.format(start);
  return format.formatRange(start, new Date(`${event.endDate}T00:00:00`));
}

function eventNote(event: GlobalEvent): string {
  return [event.description ? localized(event.description) : null, eventRange(event)]
    .filter((part) => part !== null)
    .join(" · ");
}

function AllDayRow({
  week,
  narrow,
  columns,
  onOpen,
}: {
  week: WeekView | null;
  narrow: boolean;
  columns: readonly Day[];
  onOpen?: (segment: AllDaySegment) => void;
}) {
  const segments = week ? allDaySegments(week.events, columns) : [];
  const height = narrow ? "h-8" : "h-9";
  const label = (
    <div
      className={cn(
        "flex items-center justify-end border-b pr-2 text-xs whitespace-nowrap text-hour",
        height,
      )}
    >
      {m.grid_allday_short()}
    </div>
  );
  const empty = week ? m.grid_allday_none() : m.grid_allday_general();
  if (narrow) {
    return (
      <div className={cn("col-span-full flex items-center border-b px-0.5", height)}>
        {segments.length === 0 ? (
          <span data-slide={0} className="px-2 text-xs text-muted-foreground">
            {empty}
          </span>
        ) : (
          segments.map((segment) => (
            <AllDayChip
              key={segment.from}
              segment={segment}
              prefix={m.grid_allday_short()}
              slide={0}
              onOpen={onOpen}
            />
          ))
        )}
      </div>
    );
  }
  return (
    <>
      {label}
      <div
        className={cn("relative col-span-6 grid border-b", height)}
        style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))" }}
      >
        {DAYS.map((day, i) => (
          <div
            key={day}
            className={cn(
              (i === 0 || day === Day.other || segments.length > 0) && "border-l",
              day === Day.other && "bg-surface",
            )}
            style={{ gridColumn: i + 1, gridRow: 1 }}
          />
        ))}
        {segments.length === 0 ? (
          <span
            data-slide={0}
            className="flex items-center px-2 text-xs text-muted-foreground"
            style={{ gridColumn: "1 / -1", gridRow: 1 }}
          >
            {empty}
          </span>
        ) : (
          segments.map((segment) => (
            <div
              key={segment.from}
              data-slide={segment.from}
              className="flex min-w-0 items-center px-0.5"
              style={{ gridColumn: `${segment.from + 1} / ${segment.to + 2}`, gridRow: 1 }}
            >
              <AllDayChip segment={segment} onOpen={onOpen} />
            </div>
          ))
        )}
      </div>
    </>
  );
}

function allDayTitle(segment: AllDaySegment): string {
  const days = DAYS.slice(segment.from, segment.to + 1)
    .map(dayLabel)
    .join(", ");
  return m.grid_allday_title({ days });
}

// The title alone (user decision): dates and note are in its list.
function AllDayChip({
  segment,
  prefix,
  slide,
  onOpen,
}: {
  segment: AllDaySegment;
  prefix?: string;
  slide?: number;
  onOpen?: (segment: AllDaySegment) => void;
}) {
  const [first, ...rest] = segment.events;
  const className = cn(
    "relative flex h-7 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-sm px-2 text-left text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
    first.noLectures ? "bg-input" : "bg-secondary",
  );
  const label = (
    <>
      <span className="sr-only">{allDayTitle(segment)}</span>
      {prefix && (
        <span aria-hidden className="text-muted-foreground">
          {prefix}
        </span>
      )}
      <b className="truncate font-semibold">{localized(first.title)}</b>
      {rest.length > 0 && (
        <span
          className="ml-auto shrink-0 rounded-sm bg-background/40 px-1.5 leading-5"
          aria-label={m.grid_allday_more({ count: rest.length })}
        >
          +{rest.length}
        </span>
      )}
    </>
  );
  // In the details' drawer or sheet, like a block (user request).
  if (onOpen) {
    return (
      <button
        type="button"
        data-slide={slide}
        className={className}
        onClick={() => onOpen(segment)}
      >
        {label}
      </button>
    );
  }
  return (
    <AllDayPopover
      segment={segment}
      trigger={<button type="button" data-slide={slide} className={className} />}
    >
      {label}
    </AllDayPopover>
  );
}

function AllDayPopover({
  segment,
  trigger,
  children,
}: {
  segment: AllDaySegment;
  trigger: ReactElement;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const opening = useOpening(open);
  const inTurn = useInTurn(open, opening, "popover");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      {inTurn && (
        <PopoverContent
          aria-label={allDayTitle(segment)}
          align="start"
          className="max-h-(--available-height) w-80 gap-3 overflow-y-auto"
          finalFocus={focusAfter(opening)}
        >
          <AllDayList segment={segment} />
        </PopoverContent>
      )}
    </Popover>
  );
}

function AllDayList({ segment }: { segment: AllDaySegment }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{allDayTitle(segment)}</h2>
      {segment.events.map((event) => (
        <div key={localized(event.title) + event.startDate} className="text-sm">
          <b className="font-semibold">{localized(event.title)}</b>
          <small className="block text-xs text-muted-foreground">
            {[event.noLectures ? m.grid_no_lectures_note() : null, eventNote(event)]
              .filter((part) => part !== null)
              .join(" · ")}
          </small>
        </div>
      ))}
    </div>
  );
}
