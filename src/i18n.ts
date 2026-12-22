import {
  getLocale as currentLocale,
  localStorageKey,
  overwriteGetLocale,
  type Locale,
} from "@paraglide/runtime.js";
import type { Localized } from "@/lib/primitives/meta";

export { m } from "@paraglide/messages.js";
export { baseLocale, getLocale, locales, setLocale } from "@paraglide/runtime.js";
export type { Locale } from "@paraglide/runtime.js";

// Paraglide would read localStorage again for every message. Every locale
// change reloads the page, so its first answer holds.
const resolveLocale = currentLocale;
let pageLocale: Locale | undefined;
overwriteGetLocale(() => (pageLocale ??= resolveLocale()));

export function localized(value: Localized): string {
  return currentLocale() === "de" ? value.de : value.en;
}

export function followLocaleOfOtherTabs(): void {
  const shown = currentLocale();
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== localStorageKey) return;
    if (resolveLocale() !== shown) location.reload();
  });
  // The back/forward cache may lose the event.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && resolveLocale() !== shown) location.reload();
  });
}
