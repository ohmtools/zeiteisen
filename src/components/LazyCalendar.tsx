import { lazy, Suspense, type ComponentProps } from "react";
import type { LocaleCalendar } from "@/components/LocaleCalendar";

const Calendar = lazy(() =>
  import("@/components/LocaleCalendar").then((module) => ({ default: module.LocaleCalendar })),
);

export function LazyCalendar(props: ComponentProps<typeof LocaleCalendar>) {
  return (
    <Suspense fallback={<div className="h-[17.5rem] w-[15.5rem]" />}>
      <Calendar {...props} />
    </Suspense>
  );
}
