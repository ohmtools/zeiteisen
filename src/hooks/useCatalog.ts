import { useEffect, useMemo, useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import {
  Catalog,
  emptyCatalogCache,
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
import { catalogFetcher, catalogNews, degreePrograms, dropCatalogResponses } from "@/lib/catalog";
import { catalogReach, readCatalog } from "@/lib/catalogRefresh";
import type { CatalogAnswer } from "@/lib/catalogStatus";
import { inCatalogSpelling } from "@/lib/ownDegrees";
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

// An installed app stays open for days: one read per page load offered
// timetables long replaced.
const REFRESH_EVERY = 5 * 60 * 1000;
const FRESH_FOR = 60 * 1000;

// Fixed ids: another tab and this one's own refresh may bring the same change.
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
  searching: boolean;
  answer: CatalogAnswer;
  unreachable: boolean;
  refresh: () => void;
  fetchJson: FetchJson;
  dropFor: (next: CatalogSetting) => void;
  overrides: Overrides;
} {
  const [cache, setCache] = useState<CatalogCache>(loadCatalogCache);
  const [asked, setAsked] = useState<{ url: string | null; ok: boolean } | null>(null);
  const fetchJson = useMemo(() => catalogFetcher(url), [url]);
  const latest = useRef({ mode, url, fetchJson, sources, onDates, onDropDates, own, cache });
  useEffect(() => {
    latest.current = { mode, url, fetchJson, sources, onDates, onDropDates, own, cache };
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
    () =>
      overridesOf(catalog, cache, {
        locations: own.locations,
        degrees: inCatalogSpelling(own.degrees, degreePrograms(catalog)),
      }),
    [cache, catalog, own.locations, own.degrees],
  );

  useEffect(() => {
    const refresh = (cancelled: () => boolean) => {
      const { url: from } = latest.current;
      return readCatalog(() => latest.current, cancelled, {
        onAnswer: (ok) => setAsked({ url: from, ok }),
        onIndex: (index) => setCache((previous) => ({ ...previous, index })),
        onCache: (next, before) => {
          setCache(next);
          saveCatalogCache(next);
          announce(catalogNews(before, next, latest.current.own));
        },
        onDates: (...found) => latest.current.onDates(...found),
      });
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

  // For whoever changes the setting, right before it is written. Never an effect
  // on `mode` and `url`: a tab following another one's change would drop what the
  // new catalog has brought already.
  const dropFor = (next: CatalogSetting) => {
    if (!dropsCatalog({ mode, url }, next)) return;
    cancelRef.current();
    setAsked(null);
    setCache(emptyCatalogCache);
    saveCatalogCache(emptyCatalogCache);
    void dropCatalogResponses();
    onDropDates(next);
  };

  return {
    catalog,
    ...catalogReach({ mode, url }, asked, cache.index !== null),
    refresh: () => startRef.current({ force: true }),
    fetchJson,
    dropFor,
    overrides,
  };
}
