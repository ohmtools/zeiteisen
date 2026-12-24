import { frozenIndex, readableFiles } from "@/lib/catalog";
import type { CatalogAnswer } from "@/lib/catalogStatus";
import {
  cached,
  Catalog,
  datesToInstall,
  isEntryContent,
  parseDates,
  refreshCache,
  type CatalogCache,
  type CatalogEntry,
  type CatalogIndex,
  type CatalogMode,
  type CatalogSources,
  type FetchJson,
} from "@/lib/primitives/catalog";
import type { SemesterDates } from "@/lib/primitives/meta";
import { watchStoredSetting, type CatalogSetting } from "@/lib/refresh";

// `null`: not what the index announced.
export async function readDates(
  catalog: Catalog,
  entry: CatalogEntry,
  held?: unknown,
): Promise<SemesterDates | null> {
  const raw = held ?? (await catalog.json(entry.path));
  return isEntryContent(entry, raw) ? parseDates(raw) : null;
}

export type CatalogNow = {
  mode: CatalogMode;
  fetchJson: FetchJson;
  sources: CatalogSources;
  cache: CatalogCache;
};

export type CatalogFindings = {
  onAnswer: (ok: boolean) => void;
  onIndex: (index: CatalogIndex) => void;
  onCache: (cache: CatalogCache, before: CatalogCache) => void;
  onDates: (dates: SemesterDates, entry: CatalogEntry, options: { quiet: boolean }) => void;
};

// `now` is asked again after a download: what the user has changed meanwhile counts.
export async function readCatalog(
  now: () => CatalogNow,
  cancelled: () => boolean,
  { onAnswer, onIndex, onCache, onDates }: CatalogFindings,
): Promise<void> {
  const droppedElsewhere = watchStoredSetting();
  const stale = () => cancelled() || droppedElsewhere();
  const { fetchJson } = now();
  const fresh = await Catalog.load(fetchJson);
  if (stale()) return;
  onAnswer(fresh.index !== null);
  if (!fresh.index) return;
  const { mode, cache: before } = now();
  const auto = mode === "auto";
  const index = mode === "freeze" ? frozenIndex(before, fresh.index) : fresh.index;
  onIndex(index);

  const listed = new Catalog(index, readableFiles(index, fetchJson));
  const { cache: next } = await refreshCache(before, listed, auto);
  if (stale()) return;
  onCache(next, before);

  const { sources } = now();
  const entry = datesToInstall(sources, fresh, auto);
  if (!entry) return;
  const dates = await readDates(fresh, entry, cached(next, entry));
  if (stale() || !dates) return;
  // The user may have loaded dates of their own meanwhile.
  if (datesToInstall(now().sources, fresh, auto) !== entry) return;
  onDates(dates, entry, { quiet: sources.dates === null });
}

// `asked`: the last answer and the address it came from.
export function catalogReach(
  { mode, url }: CatalogSetting,
  asked: { url: string | null; ok: boolean } | null,
  known: boolean,
): { searching: boolean; answer: CatalogAnswer; unreachable: boolean } {
  const ignored = mode === "ignore";
  const answered = asked !== null && asked.url === url;
  return {
    // No answer yet: nothing is called missing that the first read may still bring.
    searching: !ignored && !answered,
    answer: !answered ? "waiting" : asked.ok ? "ok" : "failed",
    // The user's own URL only: a site without a catalog looks just the same.
    unreachable: !ignored && url !== null && answered && !asked.ok && !known,
  };
}
