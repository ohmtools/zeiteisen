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

export function useSemesterDates(sources: Sources) {
  const [dates, setDates] = useState<SemesterDates | null>(loadDates);
  const [unsavedOwn, setUnsavedOwn] = useState(false);
  useStorageSync([DATES_KEY], () => {
    setDates(loadDates());
    setUnsavedOwn(false);
  });

  const refused = useRef(false);
  const apply = (next: SemesterDates | null, byUser: boolean): boolean => {
    setDates(next);
    setUnsavedOwn(false);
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
    manual: unsavedOwn || sources.datesManual,
    sources: unsavedOwn ? { ...sources.sources, datesManual: true } : sources.sources,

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

    install: (next: SemesterDates, entry: CatalogEntry, options?: { quiet?: boolean }) => {
      if (!apply(next, false)) return;
      if (!options?.quiet) toast.success(m.toast_catalog_dates_updated(), { id: "catalog-dates" });
      sources.markDates(entry);
    },

    removeCatalogDates: (options?: { quiet?: boolean }) => {
      catalogDrops.current++;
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
      const entry = (await Catalog.load(fetchJson)).dates;
      const raw = entry ? await fetchJson(entry.path) : undefined;
      const next = entry && isEntryContent(entry, raw) ? parseDates(raw) : null;
      if (catalogDrops.current !== dropsAtStart || isLeaving()) return;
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
