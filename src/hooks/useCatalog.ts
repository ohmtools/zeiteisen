import { useEffect, useMemo, useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import {
  cached,
  Catalog,
  datesToInstall,
  emptyCatalogCache,
  isEntryContent,
  parseDates,
  refreshCache,
  type CatalogCache,
  type CatalogEntry,
  type CatalogMode,
  type CatalogSources,
  type FetchJson,
} from "@/lib/primitives/catalog";
import type { Locations, SemesterDates } from "@/lib/primitives/meta";
import {
  CATALOG_KEY,
  loadCatalogCache,
  saveCatalogCache,
  type OwnDegreeFile,
} from "@/lib/primitives/storage";
import { catalogFetcher, catalogNews } from "@/lib/catalog";
import {
  dropsCatalog,
  refreshScheduler,
  type CatalogSetting,
  type RefreshStart,
} from "@/lib/refresh";
import { overridesOf, type Overrides } from "@/lib/primitives/overrides";

type Options = {
  mode: CatalogMode;
  url: string | null;
  sources: CatalogSources;
  onDates: (dates: SemesterDates, entry: CatalogEntry, options?: { quiet?: boolean }) => void;
  onDropDates: (next: CatalogSetting) => void;
  own: { locations: Locations | null; degrees: OwnDegreeFile[] };
};

const REFRESH_EVERY = 5 * 60 * 1000;
const FRESH_FOR = 60 * 1000;

function announce(news: { locations: boolean; degrees: boolean }) {
  if (news.locations) {
    toast.success(m.toast_catalog_locations_updated(), { id: "catalog-locations" });
  }
  if (news.degrees) {
    toast.success(m.toast_catalog_degrees_updated(), { id: "catalog-degrees" });
  }
}

export function useCatalog({ mode, url, sources, onDates, onDropDates, own }: Options): {
  catalog: Catalog;
  refresh: () => void;
  fetchJson: FetchJson;
  dropFor: (next: CatalogSetting) => void;
  overrides: Overrides;
} {
  const [cache, setCache] = useState<CatalogCache>(loadCatalogCache);
  const fetchJson = useMemo(() => catalogFetcher(url), [url]);
  const latest = useRef({ mode, fetchJson, sources, onDates, onDropDates, own, cache });
  useEffect(() => {
    latest.current = { mode, fetchJson, sources, onDates, onDropDates, own, cache };
  });
  useStorageSync([CATALOG_KEY], () => {
    const next = loadCatalogCache();
    const { cache: before, own: mine } = latest.current;
    setCache(next);
    announce(catalogNews(before, next, mine));
  });
  const startRef = useRef<RefreshStart>(() => {});
  const cancelRef = useRef(() => {});

  const ignored = mode === "ignore";
  const catalog = useMemo(
    () => (ignored ? Catalog.empty : new Catalog(cache.index, fetchJson)),
    [ignored, cache.index, fetchJson],
  );

  const overrides = useMemo(
    () => overridesOf(catalog, cache, { locations: own.locations, degrees: own.degrees }),
    [cache, catalog, own.locations, own.degrees],
  );

  useEffect(() => {
    const refresh = async (stale: () => boolean) => {
      const { fetchJson: read } = latest.current;
      const fresh = await Catalog.load(read);
      if (!fresh.index || stale()) return;
      const index = fresh.index;
      setCache((previous) => ({ ...previous, index }));

      const { mode: current, cache: before } = latest.current;
      const { cache: next } = await refreshCache(before, fresh, current === "auto");
      if (stale()) return;
      setCache(next);
      saveCatalogCache(next);
      announce(catalogNews(before, next, latest.current.own));

      const { sources: recorded, onDates: install } = latest.current;
      const entry = datesToInstall(recorded, fresh, current === "auto");
      if (!entry) return;
      const raw = cached(next, entry) ?? (await fresh.json(entry.path));
      const dates = isEntryContent(entry, raw) ? parseDates(raw) : null;
      if (stale() || !dates) return;
      install(dates, entry, { quiet: recorded.dates === null });
    };

    const scheduler = refreshScheduler({
      run: refresh,
      skip: () => latest.current.mode === "ignore",
      freshFor: FRESH_FOR,
    });
    const start = scheduler.start;
    startRef.current = start;
    cancelRef.current = scheduler.cancel;

    const onVisible = () => {
      if (document.visibilityState === "visible") start();
    };
    const onOnline = () => start({ force: true });
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") start();
    }, REFRESH_EVERY);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      scheduler.stop();
      startRef.current = () => {};
      cancelRef.current = () => {};
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  useEffect(() => {
    startRef.current({ restart: true });
  }, [mode, url]);

  const dropFor = (next: CatalogSetting) => {
    if (!dropsCatalog({ mode, url }, next)) return;
    cancelRef.current();
    setCache(emptyCatalogCache);
    saveCatalogCache(emptyCatalogCache);
    onDropDates(next);
  };

  return {
    catalog,
    refresh: () => startRef.current({ force: true }),
    fetchJson,
    dropFor,
    overrides,
  };
}
