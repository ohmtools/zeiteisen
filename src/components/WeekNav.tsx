import { useRef, useState, type ReactNode } from "react";
import { addDays, addWeeks, differenceInCalendarWeeks, startOfISOWeek } from "date-fns";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { m } from "@/i18n";
// Not `Popup`: it brings every kind of popup into the first load, 25 KB gzip.
import { ResponsivePopover } from "@/components/ohmtools/responsive-popover";
import { Button } from "@/components/ui/button";
import { LazyCalendar } from "@/components/LazyCalendar";
import { isoWeek } from "@/lib/primitives/week";
import { useNow } from "@/hooks/useNow";
import { shortDate } from "@/lib/subjects";
import { calendarWeek } from "@/lib/view";
import { useSlideOnChange } from "@/hooks/useSlideOnChange";
import { slideIn } from "@/lib/ohmtools/motion";
import type { Step } from "@/lib/ohmtools/steps";

// By the calendar: on Sunday the week the app opens on reads "Next week".
function relativeWeekLabel(weekStart: Date, now: Date): string {
  const offset = differenceInCalendarWeeks(weekStart, now, {
    weekStartsOn: 1,
  });
  if (offset === 0) return m.week_this();
  if (offset === 1) return m.week_following();
  if (offset === -1) return m.week_last();
  return offset > 0 ? m.week_in({ count: offset }) : m.week_ago({ count: -offset });
}

function weekRangeLabel(weekStart: Date): string {
  return `${shortDate(weekStart)}–${shortDate(addDays(weekStart, 6))}`;
}

// Gives the header's label its width whatever the week, or paging would bring a
// second header row in some: a two-digit week, from and to two-digit days and months.
const WIDEST_WEEK = new Date(2026, 11, 21);

function WidestRelativeLabel() {
  const labels = [
    m.week_this(),
    m.week_following(),
    m.week_last(),
    m.week_in({ count: 20 }),
    m.week_ago({ count: 20 }),
  ];
  return (
    <span className="grid *:col-start-1 *:row-start-1">
      {labels.map((label) => (
        <span key={label}>{label}</span>
      ))}
    </span>
  );
}

type WeekNavProps = {
  value: Date;
  onChange: (weekStart: Date) => void;
  onToday: () => void;
  atToday: boolean;
  step: Step;
  className?: string;
};

export function WeekNav({ value, onChange, onToday, atToday, step, className }: WeekNavProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const now = useNow();
  const compact = step === "compact";
  const pick = (weekStart: Date) => {
    onChange(weekStart);
    setPickerOpen(false);
  };
  const labelRef = useRef<HTMLSpanElement>(null);
  useSlideOnChange(value.getTime(), (direction) => {
    if (labelRef.current) slideIn(labelRef.current, direction, { distance: 12 });
  });
  const labelOf = (week: Date, relative: ReactNode) => (
    <>
      {!compact && <span className="text-sm font-medium">{relative}</span>}
      <span
        className={cn(
          "font-mono text-xs",
          compact ? "font-medium text-foreground" : "text-muted-foreground",
        )}
      >
        {m.week_number({ number: isoWeek(week) })}
      </span>
      <span
        className={cn(
          "font-mono text-xs text-muted-foreground",
          compact && "hidden md:inline short:max-[56rem]:hidden",
        )}
      >
        {!compact && "· "}
        {weekRangeLabel(week)}
      </span>
    </>
  );
  const row = "flex h-5 min-w-0 items-center justify-center gap-x-2 whitespace-nowrap";
  const label = (
    <span className="grid min-w-0 *:col-start-1 *:row-start-1">
      {step !== "narrow" && (
        <span aria-hidden className={cn(row, "invisible")}>
          {labelOf(WIDEST_WEEK, <WidestRelativeLabel />)}
        </span>
      )}
      {/* One line high and wrapping: a range without space wraps out of sight
          whole, cut in half it would read as another one. */}
      <span ref={labelRef} className={cn(row, "flex-wrap overflow-hidden")}>
        {labelOf(value, relativeWeekLabel(value, now))}
      </span>
    </span>
  );
  const trigger = (
    <Button
      variant="ghost"
      className={cn("h-9 min-w-0 gap-2 px-2", step === "narrow" && "flex-1 px-0")}
      title={m.week_pick()}
      aria-haspopup="dialog"
    >
      {label}
    </Button>
  );

  return (
    <div className={cn("flex min-w-0 items-center", className)}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={m.week_prev()}
        onClick={() => onChange(addWeeks(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <ResponsivePopover
        trigger={trigger}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={m.week_pick()}
        titleHidden
        className="w-auto gap-0 p-0 pb-[env(safe-area-inset-bottom)]"
      >
        <WeekPicker value={value} now={now} onPick={pick} />
      </ResponsivePopover>
      <Button
        variant="ghost"
        size="icon"
        // The icon alone (user decision).
        aria-label={m.week_today()}
        title={m.week_today()}
        disabled={atToday}
        onClick={onToday}
      >
        <CalendarCheck />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={m.week_next()}
        onClick={() => onChange(addWeeks(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

function WeekPicker({
  value,
  now,
  onPick,
}: {
  value: Date;
  now: Date;
  onPick: (weekStart: Date) => void;
}): ReactNode {
  // The calendar's (user request): on Sunday the way back to the week ending.
  const thisWeek = calendarWeek(now);
  return (
    <div className="flex flex-col">
      <LazyCalendar
        showWeekNumber
        defaultMonth={value}
        modifiers={{ shown: { from: value, to: addDays(value, 6) } }}
        modifiersClassNames={{
          shown: "rounded-none! bg-accent [&:nth-child(2)]:rounded-l-md! last:rounded-r-md!",
        }}
        onDayClick={(day) => onPick(startOfISOWeek(day))}
        className="mx-auto bg-transparent"
        classNames={{
          today: "bg-transparent [&>button]:bg-red [&>button]:text-red-foreground",
        }}
      />
      <div className="border-t p-3">
        <Button
          variant="secondary"
          className="w-full"
          disabled={value.getTime() === thisWeek}
          onClick={() => onPick(new Date(thisWeek))}
        >
          <CalendarCheck data-icon="inline-start" />
          {m.week_this()}
        </Button>
      </div>
    </div>
  );
}
