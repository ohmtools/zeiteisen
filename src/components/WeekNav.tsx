import { useRef, useState, type ReactNode } from "react";
import { addDays, addWeeks, differenceInCalendarWeeks, startOfISOWeek } from "date-fns";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { getLocale, m } from "@/i18n";
import { ResponsivePopover } from "@/components/ohmtools/responsive-popover";
import { Button } from "@/components/ui/button";
import { LazyCalendar } from "@/components/LazyCalendar";
import { isoWeek } from "@/lib/primitives/week";
import { useNow } from "@/hooks/useNow";
import { calendarWeek } from "@/lib/view";
import { useSlideOnChange } from "@/hooks/useSlideOnChange";
import { slideIn } from "@/lib/ohmtools/motion";
import type { Step } from "@/lib/ohmtools/steps";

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
  return new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "numeric" }).formatRange(
    weekStart,
    addDays(weekStart, 6),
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
  const label = (
    <span ref={labelRef} className="flex min-w-0 items-center gap-2">
      {!compact && (
        <span className="shrink-0 text-sm font-medium">{relativeWeekLabel(value, now)}</span>
      )}
      <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
        <span className={cn(compact && "font-medium text-foreground")}>
          {m.week_number({ number: isoWeek(value) })}
        </span>
        <span className={cn(compact ? "hidden md:inline" : "max-[23rem]:hidden")}>
          {compact ? " " : " · "}
          {weekRangeLabel(value)}
        </span>
      </span>
    </span>
  );
  const trigger = (
    <Button
      variant="ghost"
      className={cn("h-9 min-w-0 gap-2 px-2", step === "narrow" && "flex-1")}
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
