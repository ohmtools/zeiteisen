import type { PopupProps } from "~/components/late-popup";
import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import { type Day, mondayOf } from "~/lib/days";
import details from "~/lib/texts/details.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(details);

/** The calendar at the button that names the week */
export function WeekPicker(props: PopupProps<"calendar">) {
  const { open, plan, now } = useApp();
  const thisWeek = () => mondayOf(now().day);
  const goTo = (day: Day) => {
    if (!props.isOpen) return;
    plan.goTo({ week: mondayOf(day) });
    open.hide();
  };
  /** The shown week is one band. */
  const lookOf = (day: Day) => {
    if (day === now().day) return "bg-red text-red-foreground";
    return mondayOf(day) === plan.week()
      ? "rounded-none bg-accent [tr>td:nth-child(2)>&]:rounded-l-md [tr>td:last-child>&]:rounded-r-md"
      : undefined;
  };
  return (
    <PopupPopover
      open={props.isOpen}
      onOpenChange={(isOpen) => !isOpen && open.hide()}
      anchor={props.popup.anchor}
      title={text("pickWeek")}
      class="items-center compact:w-auto"
    >
      <Calendar
        class="p-0"
        value={null}
        onValueChange={goTo}
        defaultMonth={plan.week().slice(0, 7)}
        dayClass={lookOf}
      />
      <div class="w-full border-t pt-4">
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
