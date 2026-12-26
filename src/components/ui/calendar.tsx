// ohmtools/design: solid/src/components/ui/calendar.tsx (copied by `ohmtools-design add`, do not edit)
import { ChevronLeft, ChevronRight } from "@lucide/solid";
import * as CalendarPrimitive from "@ui-sdk/solid/calendar";
import { weekday } from "@ui-sdk/solid/date";
import { Show, useContext } from "solid-js";

import { buttonVariants } from "~/components/ui/button";
import { isoWeek } from "~/lib/ohmtools/iso-week";
import { WordsContext } from "~/lib/ohmtools/words-context";
import { cn } from "~/lib/utils";

/** Days are written like `2026-12-10`, months like `2026-12` */
type CalendarProps = (
  | {
      mode?: "single";
      value: string | null;
      onValueChange: (day: string) => void;
    }
  | {
      mode: "multiple";
      value: string[];
      onValueChange: (days: string[]) => void;
    }
) & {
  /** The month shown first; without it that of the picked day, or today's */
  defaultMonth?: string;
  /** A look of its own for a day, with a ground */
  dayClass?: (day: string) => string | undefined;
  class?: string;
};

const Calendar = (props: CalendarProps) => {
  const words = useContext(WordsContext);
  return (
    <CalendarPrimitive.Calendar
      mode={props.mode}
      value={props.value}
      onValueChange={(value) =>
        (props.onValueChange as (value: unknown) => void)(value)
      }
      defaultMonth={props.defaultMonth}
      locale={words().locale}
      weekStartsOn={1}
      weekdayFormat="two-letter"
      class={cn(
        "p-3 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)] w-fit",
        props.class,
      )}
    >
      <div class="flex items-center">
        <CalendarPrimitive.CalendarPrevious
          aria-label={words().previousMonth}
          class={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronLeft />
        </CalendarPrimitive.CalendarPrevious>
        <CalendarPrimitive.CalendarHeading
          render={(month) => <div {...month} />}
          class="flex-1 text-center text-sm font-medium"
        />
        <CalendarPrimitive.CalendarNext
          aria-label={words().nextMonth}
          class={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronRight />
        </CalendarPrimitive.CalendarNext>
      </div>
      <CalendarPrimitive.CalendarGrid class="-mb-2 w-full min-w-[calc(8*var(--cell-size))] table-fixed border-separate border-spacing-x-0 border-spacing-y-2">
        <CalendarPrimitive.CalendarWeekdays>
          {(index) => (
            <>
              <Show when={index === 0}>
                <td />
              </Show>
              <CalendarPrimitive.CalendarWeekday
                index={index}
                class="text-center text-xs font-normal text-muted-foreground"
              />
            </>
          )}
        </CalendarPrimitive.CalendarWeekdays>
        <CalendarPrimitive.CalendarWeeks>
          {(cell) => (
            <>
              <Show when={weekday(cell.date) === 1}>
                <th
                  scope="row"
                  aria-label={`${words().week} ${isoWeek(cell.date)}`}
                  class="text-center text-xs font-normal text-muted-foreground"
                >
                  {isoWeek(cell.date)}
                </th>
              </Show>
              <CalendarPrimitive.CalendarDay
                value={cell.date}
                class={(day) => dayLook(day, props.dayClass?.(cell.date))}
              />
            </>
          )}
        </CalendarPrimitive.CalendarWeeks>
      </CalendarPrimitive.CalendarGrid>
    </CalendarPrimitive.Calendar>
  );
};

const dayLook = (day: CalendarPrimitive.CalendarDayState, own?: string) =>
  cn(
    "h-(--cell-size) rounded-(--cell-radius) border border-transparent p-0 text-center text-sm outline-none select-none focus-visible:relative focus-visible:z-10 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
    day.outside && "text-muted-foreground",
    day.today && "bg-muted text-foreground",
    day.selected && "bg-primary text-primary-foreground",
    day.disabled && "opacity-50",
    own ??
      (!day.selected &&
        "hover:bg-muted hover:text-foreground dark:hover:bg-muted/50"),
  );

export { Calendar, type CalendarProps };
