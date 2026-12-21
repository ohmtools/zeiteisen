import type { ComponentProps } from "react";
import { de, enUS } from "react-day-picker/locale";
import { getLocale } from "@/i18n";
import { Calendar } from "@/components/ui/calendar";

const CALENDAR_LOCALES = { en: enUS, de };

export function LocaleCalendar(props: ComponentProps<typeof Calendar>) {
  return <Calendar weekStartsOn={1} locale={CALENDAR_LOCALES[getLocale()]} {...props} />;
}
