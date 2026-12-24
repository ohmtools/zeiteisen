import { cn } from "cn";
import { m } from "@/i18n";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WEEK_FILTERS, type WeekFilter } from "@/lib/layout";
import { SHORT_QUERY, useMedia } from "@/lib/ohmtools/steps";

export type View = "week" | "general";

function isFilter(value: unknown): value is WeekFilter {
  return WEEK_FILTERS.some((filter) => filter === value);
}

const LIST = "h-9 w-full compact:w-auto";
const TRIGGER = "px-3 short:px-2";

const FILTER_LABEL: Record<WeekFilter, () => string> = {
  all: m.filter_all,
  even: m.filter_even,
  odd: m.filter_odd,
};

// With the long labels a short screen's header takes two rows, and the German ones
// are wider than the bar below 360px.
const SHORT_LABEL_QUERY = `${SHORT_QUERY}, (width < 22.5rem)`;

const FILTER_SHORT: Record<WeekFilter, () => string> = {
  all: m.filter_all_short,
  even: m.filter_even_short,
  odd: m.filter_odd_short,
};

export function WeekFilterSwitch({
  value,
  onChange,
  className,
}: {
  value: WeekFilter;
  onChange: (filter: WeekFilter) => void;
  className?: string;
}) {
  const labels = useMedia(SHORT_LABEL_QUERY) ? FILTER_SHORT : FILTER_LABEL;
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (isFilter(next)) onChange(next);
      }}
      className={cn("min-w-0", className)}
    >
      <TabsList aria-label={m.filter_label()} className={LIST}>
        {WEEK_FILTERS.map((filter) => (
          <TabsTrigger key={filter} value={filter} className={TRIGGER}>
            {labels[filter]()}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
