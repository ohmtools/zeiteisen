import type { ComponentProps } from "react";
import { de, enUS } from "react-day-picker/locale";
import { getLocale } from "@/i18n";
import { Calendar } from "@/components/ui/calendar";

const CALENDAR_LOCALES = { en: enUS, de };

export function LocaleCalendar(props: ComponentProps<typeof Calendar>) {
  // `ISOWeek`: an English calendar would number its weeks the US way.
  return <Calendar ISOWeek locale={CALENDAR_LOCALES[getLocale()]} {...props} />;
}
