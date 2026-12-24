import {
  getLocale as currentLocale,
  getLocaleForUrl,
  localStorageKey,
  overwriteGetLocale,
  setLocale,
  type Locale,
} from "@paraglide/runtime.js";
import type { Localized } from "@/lib/primitives/meta";
import { reloadOnceNothingIsLost } from "@/lib/reload";

export { m } from "@paraglide/messages.js";
export { baseLocale, getLocale, locales } from "@paraglide/runtime.js";
export type { Locale } from "@paraglide/runtime.js";

// Paraglide would read localStorage again for every message. Every locale
// change reloads the page, so its first answer holds. Its own `getLocale` also
// stores what it detected as if it were chosen; the URL plays no part here.
const resolveLocale = () => getLocaleForUrl("/");
let pageLocale: Locale | undefined;
overwriteGetLocale(() => (pageLocale ??= resolveLocale()));

export function localized(value: Localized): string {
  return currentLocale() === "de" ? value.de : value.en;
}

// Paraglide reloads even when the browser refuses to keep the choice: the page
// would come back in the old language, without what was never saved.
export function changeLocale(locale: Locale): boolean {
  try {
    localStorage.setItem(localStorageKey, locale);
  } catch {
    return false;
  }
  void setLocale(locale);
  return true;
}

export function followLocaleOfOtherTabs(): void {
  const shown = currentLocale();
  const follow = () => reloadOnceNothingIsLost(() => resolveLocale() !== shown);
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === localStorageKey) follow();
  });
  // The back/forward cache may lose the event.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) follow();
  });
}
