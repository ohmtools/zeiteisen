import { createMediaQuery } from "@solid-primitives/media";

import type { PopupProps } from "~/components/late-popup";
import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import { type Day, mondayOf, weekAround } from "~/lib/days";
import { QUERIES } from "~/lib/ohmtools/steps";
import details from "~/lib/texts/details.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(details);

export function WeekPicker(props: PopupProps<"calendar">) {
  const { open, plan, now } = useApp();
  const isShort = createMediaQuery(QUERIES.short);
  const thisWeek = () => mondayOf(now().day);
  const goTo = (day: Day) => {
    if (!props.isOpen) return;
    plan.goTo({ week: mondayOf(day) });
    open.hide();
  };
  /** The shown week is one band. */
  const lookOf = (day: Day) => {
    if (day === now().day)
      return "bg-red text-red-foreground forced-colors:underline";
    return mondayOf(day) === plan.week()
      ? "rounded-none text-accent-foreground data-outside:text-muted-foreground bg-accent nth-2:rounded-l-md last:rounded-r-md forced-color-adjust-none forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]"
      : undefined;
  };
  return (
    <PopupPopover
      open={props.isOpen}
      onOpenChange={(isOpen) => !isOpen && open.hide()}
      anchor={props.popup.anchor}
      title={text("pickWeek")}
      side={isShort() ? "right" : "bottom"}
    >
      <Calendar
        class="p-0"
        // The shown week as picked days: a screen reader says so, and the keyboard begins there.
        mode="multiple"
        value={weekAround(plan.week())}
        onValueChange={(days) =>
          goTo(days.find((day) => mondayOf(day) !== plan.week()) ?? plan.week())
        }
        defaultMonth={plan.week().slice(0, 7)}
        dayClass={lookOf}
      />
      {/* On a phone on its side a month of six weeks and the button fit without scrolling. */}
      <div class="w-full border-t pt-4 short:-mt-2 short:border-t-0 short:pt-0">
        <Button
          variant="secondary"
          class="w-full"
          disabled={plan.week() === thisWeek()}
          onClick={() => goTo(thisWeek())}
        >
          {text("calendarThisWeek")}
        </Button>
      </div>
    </PopupPopover>
  );
}
