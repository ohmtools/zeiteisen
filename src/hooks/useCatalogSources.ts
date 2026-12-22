import { useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { m } from "@/i18n";
import { catalogDatesNews } from "@/lib/catalog";
import { toast } from "@/lib/ohmtools/toast";
import type { CatalogEntry, CatalogMode, CatalogSources } from "@/lib/primitives/catalog";
import {
  CATALOG_MODE_KEY,
  CATALOG_URL_KEY,
  loadCatalogCache,
  loadCatalogMode,
  loadCatalogUrl,
  loadSources,
  saveCatalogMode,
  saveCatalogUrl,
  saveSources,
  SOURCES_KEY,
} from "@/lib/primitives/storage";

export function useCatalogSources() {
  const [sources, setSources] = useState<CatalogSources>(loadSources);
  const [mode, setModeState] = useState<CatalogMode>(loadCatalogMode);
  const [url, setUrlState] = useState<string | null>(loadCatalogUrl);
  useStorageSync([SOURCES_KEY, CATALOG_MODE_KEY, CATALOG_URL_KEY], () => {
    const next = loadSources();
    if (catalogDatesNews(sources, next, loadCatalogCache().index)) {
      toast.success(m.toast_catalog_dates_updated(), { id: "catalog-dates" });
    }
    setSources(next);
    setModeState(loadCatalogMode());
    setUrlState(loadCatalogUrl());
  });

  const write = (update: (previous: CatalogSources) => CatalogSources) => {
    setSources((previous) => {
      const next = update(previous);
      if (next !== previous) saveSources(next);
      return next;
    });
  };

  const saved = (ok: boolean): boolean => {
    if (!ok) toast.error(m.upload_error_storage(), { id: "storage" });
    return ok;
  };

  return {
    datesManual: sources.datesManual,
    sources,
    mode,
    setMode: (next: CatalogMode): boolean => {
      setModeState(next);
      return saved(saveCatalogMode(next));
    },
    url,
    setUrl: (next: string | null): boolean => {
      setUrlState(next);
      return saved(saveCatalogUrl(next));
    },
    markDates: (entry: CatalogEntry) =>
      write((previous) => ({ ...previous, dates: { path: entry.path, hash: entry.hash } })),
    forgetDates: () =>
      write((previous) => (previous.dates === null ? previous : { ...previous, dates: null })),
    setDatesManual: (manual: boolean) =>
      write((previous) =>
        previous.datesManual === manual ? previous : { ...previous, datesManual: manual },
      ),
  };
}
