import { useEffect, useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { requestPersistence } from "@/lib/persist";
import { toast } from "@/lib/ohmtools/toast";
import { isLeaving, watchStoredSetting } from "@/lib/refresh";
import { setUnsaved as holdReload } from "@/lib/reload";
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

export function useSemesterDates(sources: Sources) {
  const [dates, setDates] = useState<SemesterDates | null>(loadDates);
  const [unsaved, setUnsaved] = useState<"own" | "catalog" | null>(null);
  const unsavedOwn = unsaved === "own";
  useEffect(() => holdReload("dates", unsavedOwn), [unsavedOwn]);
  useStorageSync([DATES_KEY], () => {
    setDates(loadDates());
    setUnsaved(null);
  });

  // The catalog tries again on every refresh: one toast for all of them.
  const refused = useRef(false);
  const apply = (next: SemesterDates | null, byUser: boolean): boolean => {
    setDates(next);
    setUnsaved(null);
    const saved = saveDates(next);
    if (saved) {
      refused.current = false;
      if (byUser) requestPersistence();
    } else if (byUser || !refused.current) {
      refused.current = true;
      toast.error(m.upload_error_storage(), { id: "storage" });
    }
    return saved;
  };
  const catalogDrops = useRef(0);

  return {
    dates,
    // Own dates the browser refused to store are the user's as long as they show:
    // the catalog installs nothing over them, and a backup says so.
    manual: unsavedOwn || sources.datesManual,
    sources: unsavedOwn ? { ...sources.sources, datesManual: true } : sources.sources,

    upload: async (file: File) => {
      const upload = await loadUpload();
      if (!upload) return;
      const { backwardEvents, readDatesFile, toastUploadError } = upload;
      const result = await readDatesFile(file);
      if ("error" in result) return toastUploadError(result.error);
      if (!apply(result.data, true)) {
        setUnsaved("own");
        return;
      }
      toast.success(m.upload_dates_loaded(), { description: m.upload_own_no_updates() });
      const backward = backwardEvents(result.data);
      if (backward.length > 0) {
        toast.warning(m.upload_dates_backward(), { description: backward.join(", ") });
      }
      // The catalog keeps its hands off until the user asks for its dates again.
      sources.setDatesManual(true);
    },

    install: (next: SemesterDates, entry: CatalogEntry, options?: { quiet?: boolean }) => {
      // Only what storage holds gets a record of where it came from.
      if (!apply(next, false)) {
        setUnsaved("catalog");
        return;
      }
      if (!options?.quiet) toast.success(m.toast_catalog_dates_updated(), { id: "catalog-dates" });
      sources.markDates(entry);
    },

    removeCatalogDates: (options?: { quiet?: boolean }) => {
      catalogDrops.current++;
      if (unsaved === "catalog" && (sources.datesManual || sources.sources.dates === null)) {
        // Never stored: what storage holds shows again, the user's own dates among it.
        setDates(loadDates());
        setUnsaved(null);
        if (!options?.quiet) toast.success(m.toast_catalog_dates_removed());
        return;
      }
      if (sources.datesManual || sources.sources.dates === null) return;
      if (unsavedOwn) {
        if (saveDates(null)) sources.forgetDates();
        return;
      }
      if (!apply(null, false)) return;
      sources.forgetDates();
      if (!options?.quiet) toast.success(m.toast_catalog_dates_removed());
    },

    // Not named `use…`: the React Compiler would take it for a hook.
    switchToCatalogDates: async (fetchJson: FetchJson) => {
      const dropsAtStart = catalogDrops.current;
      const droppedElsewhere = watchStoredSetting();
      const entry = (await Catalog.load(fetchJson)).dates;
      const raw = entry ? await fetchJson(entry.path) : undefined;
      const next = entry && isEntryContent(entry, raw) ? parseDates(raw) : null;
      // Dropped by the user, or a restore is reloading the page, during the download.
      if (catalogDrops.current !== dropsAtStart || droppedElsewhere() || isLeaving()) return;
      if (!entry || !next) {
        toast.error(m.catalog_error_fetch({ file: entry?.path ?? "dates.json" }));
        return;
      }
      if (!apply(next, true)) {
        setUnsaved("catalog");
        return;
      }
      toast.success(m.toast_catalog_dates_updated());
      sources.markDates(entry);
      sources.setDatesManual(false);
    },
  };
}
