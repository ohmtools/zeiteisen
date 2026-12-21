import { useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { requestPersistence } from "@/lib/persist";
import { toast } from "@/lib/ohmtools/toast";
import { isLeaving } from "@/lib/refresh";
import { loadUpload } from "@/lib/uploader";
import { m } from "@/i18n";
import {
  Catalog,
  isEntryContent,
  parseDates,
  type CatalogEntry,
  type CatalogSources,
  type FetchJson,
} from "@/lib/primitives/catalog";
import type { SemesterDates } from "@/lib/primitives/meta";
import { DATES_KEY, loadDates, saveDates } from "@/lib/primitives/storage";

type Sources = {
  datesManual: boolean;
  sources: CatalogSources;
  markDates: (entry: CatalogEntry) => void;
  forgetDates: () => void;
  setDatesManual: (manual: boolean) => void;
};

// Owns `tt.dates.v1`. The app holds one dates file at a time: the catalog
// installs its own and keeps it current, unless the user uploaded theirs —
// `switchToCatalogDates` hands control back.
export function useSemesterDates(sources: Sources) {
  const [dates, setDates] = useState<SemesterDates | null>(loadDates);
  // The dates shown are an own file the browser refused to store: the user's
  // for as long as they show, and in a backup, though nothing stored says so.
  const [unsavedOwn, setUnsavedOwn] = useState(false);
  // Dates installed or uploaded in another tab.
  useStorageSync([DATES_KEY], () => {
    setDates(loadDates());
    setUnsavedOwn(false);
  });

  // `false` when the browser refused the write: the dates still show until a
  // reload, and the caller records nothing about where they came from.
  // `persist` only for the user's own actions: the catalog installing its
  // dates on a first visit must not trigger Firefox's storage prompt.
  // A refused write is said once for what the catalog does by itself (it
  // tries again on every refresh) until a write succeeds again; every time
  // for what the user did.
  const refused = useRef(false);
  const apply = (next: SemesterDates | null, persist: boolean): boolean => {
    setDates(next);
    setUnsavedOwn(false);
    const saved = saveDates(next);
    if (saved) {
      refused.current = false;
      if (persist) requestPersistence();
    } else if (persist || !refused.current) {
      refused.current = true;
      // One toast with the setting refused beside it (`useCatalogSources`).
      toast.error(m.upload_error_storage(), { id: "storage" });
    }
    return saved;
  };
  // Counts the drops of catalog dates: a switch to the catalog's dates still
  // downloading when the catalog is switched off or another one set must
  // not install the old one's after the drop.
  const drops = useRef(0);

  return {
    dates,
    manual: unsavedOwn || sources.datesManual,
    // Where the dates shown came from: what is stored, but for refused own ones.
    sources: unsavedOwn ? { ...sources.sources, datesManual: true } : sources.sources,

    // A file the user picked by hand: theirs from now on. There is no panel
    // for it in the settings, so a refused file is a toast with zod's
    // details. `@/lib/upload` (and zod's locales) load on the first upload
    // only.
    upload: async (file: File) => {
      const upload = await loadUpload();
      if (!upload) return;
      const { backwardEvents, readDatesFile, toastUploadError } = upload;
      const result = await readDatesFile(file);
      if ("error" in result) return toastUploadError(result.error);
      if (!apply(result.data, true)) {
        setUnsavedOwn(true);
        return;
      }
      toast.success(m.upload_dates_loaded(), { description: m.upload_own_no_updates() });
      const backward = backwardEvents(result.data);
      if (backward.length > 0) {
        toast.warning(m.upload_dates_backward(), { description: backward.join(", ") });
      }
      sources.setDatesManual(true);
    },

    // What the catalog installs by itself: quiet on the first install, one
    // toast when it replaces dates that came from the catalog before.
    install: (next: SemesterDates, entry: CatalogEntry, options?: { quiet?: boolean }) => {
      if (!apply(next, false)) return;
      // The same id as the other tabs' toast (`useCatalogSources`).
      if (!options?.quiet) toast.success(m.toast_catalog_dates_updated(), { id: "catalog-dates" });
      sources.markDates(entry);
    },

    // The catalog is ignored or another one was set: dates it installed go
    // with it. The user's own dates stay.
    // `quiet` when another catalog is about to install its own.
    removeCatalogDates: (options?: { quiet?: boolean }) => {
      drops.current++;
      if (sources.datesManual || sources.sources.dates === null) return;
      // Own dates it refused to store stay in view, only the stored ones go.
      if (unsavedOwn) {
        if (saveDates(null)) sources.forgetDates();
        return;
      }
      if (!apply(null, false)) return;
      sources.forgetDates();
      if (!options?.quiet) toast.success(m.toast_catalog_dates_removed());
    },

    // The settings' way back: take the catalog's dates again and let it
    // keep them current. It fetches on its own, because it may run long after
    // the last catalog refresh.
    // Not named `use…`: it is no hook, and the React Compiler would refuse
    // the component calling it from a callback.
    switchToCatalogDates: async (fetchJson: FetchJson) => {
      const at = drops.current;
      const entry = (await Catalog.load(fetchJson)).dates;
      const raw = entry ? await fetchJson(entry.path) : undefined;
      // Only the file the index lists (see `useCatalog`).
      const next = entry && isEntryContent(entry, raw) ? parseDates(raw) : null;
      if (drops.current !== at || isLeaving()) return;
      if (!entry || !next) {
        toast.error(m.catalog_error_fetch({ file: entry?.path ?? "dates.json" }));
        return;
      }
      if (!apply(next, true)) return;
      toast.success(m.toast_catalog_dates_updated());
      sources.markDates(entry);
      sources.setDatesManual(false);
    },
  };
}
