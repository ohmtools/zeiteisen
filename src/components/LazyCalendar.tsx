import { lazy, Suspense, type ComponentProps } from "react";
import { cn } from "cn";
import { m } from "@/i18n";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import type { LocaleCalendar } from "@/components/LocaleCalendar";

const load = () =>
  import("@/components/LocaleCalendar").then(
    (module) => ({ default: module.LocaleCalendar }),
    (error: unknown) => {
      // `lazy` never asks again after a failure; back online, the next opening must.
      Calendar = lazy(load);
      throw error;
    },
  );

let Calendar = lazy(load);

// The only way to a calendar: react-day-picker stays out of the first load.
export function LazyCalendar(props: ComponentProps<typeof LocaleCalendar>) {
  return (
    <ErrorBoundary
      fallback={
        <p className={cn("max-w-[15.5rem] p-3 text-sm", props.className)}>{m.app_error_text()}</p>
      }
    >
      <Suspense fallback={<div className="h-[17.5rem] w-[15.5rem]" />}>
        <Calendar {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
