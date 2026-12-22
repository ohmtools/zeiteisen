import { lazy, Suspense, type ComponentProps } from "react";
import { m } from "@/i18n";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import type { LocaleCalendar } from "@/components/LocaleCalendar";

const Calendar = lazy(() =>
  import("@/components/LocaleCalendar").then((module) => ({ default: module.LocaleCalendar })),
);

export function LazyCalendar(props: ComponentProps<typeof LocaleCalendar>) {
  return (
    <ErrorBoundary fallback={<p className="max-w-[15.5rem] text-sm">{m.app_error_text()}</p>}>
      <Suspense fallback={<div className="h-[17.5rem] w-[15.5rem]" />}>
        <Calendar {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
