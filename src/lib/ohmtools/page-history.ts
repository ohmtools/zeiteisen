// ohmtools/design: shadcn/src/lib/ohmtools/page-history.ts (copied by `ohmtools-design add`, do not edit)

// The browser's back button or gesture on a page of its own (a panel on
// phones, the settings, a long dialog: specs/app-shell.md, "Back"). To the
// browser an app is one page, so back left the app instead of the page. Every
// open level (the page, a panel's sub view or a section of the settings on it,
// a dialog's page over both, a popup over any of them) reports here (`useBack`
// in `use-back.ts`) and gets one history entry; back then does what the
// level's back arrow or its Cancel does. The entries follow the open levels:
//
// - A level opens: an entry is added, but only while the browser counts a tap
//   or a key. Browsers skip entries added without one, so a page open on the
//   first render gets its entry with the next tap; until then back leaves the
//   app, as it would anyway.
// - A level closes any other way (its arrow, Escape, the app, a phone turned
//   sideways): we go back from its entry, or the next back press would do
//   nothing.
// - Both happen after the current task: what closes and opens within one
//   (another panel, StrictMode's second effect) keeps its entry.
//
// The entry of a closed level cannot be removed: it stays ahead, or under an
// entry the app added on top of it. Such a leftover stands for nothing and is
// only passed over, whichever way the person comes to it.
//
// Which entries are ours is kept apart from the entries (their keys, in
// `sessionStorage` for a reload): `history.state` is the app's, and an app
// that writes it would wipe our mark. The address is the app's too. Apps keep
// their state in both (`replaceState` on every change), so the entry a page
// leaves often has a newer address and state than the one it returns to: they
// move along, and the app hears nothing of the move (no `popstate`, no
// `hashchange`), or it would load its old state.
//
// Needs the Navigation API, the only way to tell the entries apart. Without it
// (Safari before 26.2, Firefox before 147) nothing happens here and back
// leaves the app, as it always did.

type Entry = { key: string; index: number; sameDocument: boolean };
type Navigation = EventTarget & {
  readonly currentEntry: Entry | null;
  entries: () => Entry[];
  traverseTo: (key: string) => { committed: Promise<unknown>; finished: Promise<unknown> };
};

// From the bottom up, whatever order they open in.
const LAYERS = ["page", "sub", "dialog", "popup"] as const;
export type Layer = (typeof LAYERS)[number];

// `seen`: the browser has shown the way back itself (a swipe). `false`: the
// level has no way back (no Cancel) and stays.
type Back = (seen: boolean) => boolean;

type Level = { layer: Layer; back: Back; asked: boolean };

const STORAGE_KEY = "ohmtools.pages";

// The open levels, the lowest first, and the keys of their entries: `held[i]`
// belongs to `levels[i]`, the last ones may still wait for theirs.
const levels: Level[] = [];
let held: string[] = [];
// The keys of all entries added here, the leftovers too.
let own = new Set<string>();
let navigation: Navigation | undefined;
let queued = false;
// Entries wait for the next tap or key.
let waiting = false;
// The entry we are on our way to.
let target: string | null = null;
// The current entry as the app left it: once it is left, nothing tells.
let last: { index: number; url: string; state: unknown } | undefined;
// The address the browser went to and we took back.
let undone: string | null = null;

// Reports a level as open; what it returns reports it as closed.
export function openLevel(layer: Layer, back: Back): () => void {
  const level: Level = { layer, back, asked: false };
  const above = levels.findIndex((one) => LAYERS.indexOf(one.layer) > LAYERS.indexOf(layer));
  levels.splice(above === -1 ? levels.length : above, 0, level);
  later();
  return () => {
    levels.splice(levels.indexOf(level), 1);
    later();
  };
}

// Follows the browser's history while the shell is there (`AppShell`).
export function followHistory(): () => void {
  const found = (window as unknown as { navigation?: Navigation }).navigation;
  // `null` where there is no history of our own (a sandboxed frame).
  if (!found?.currentEntry) return () => {};
  navigation = found;
  found.addEventListener("currententrychange", onEntryChange);
  own = new Set([...own, ...stored()]);
  // Ours always lie on one of the same document. If not, another document took
  // the entry's place and its key (`location.replace`): it is the app's.
  if (!entries()[here() - 1]?.sameDocument) own.delete(found.currentEntry.key);
  remember();
  // Reloaded on one of ours: down from it, its page starts anew if at all.
  later();
  return () => {
    found.removeEventListener("currententrychange", onEntryChange);
    navigation = undefined;
  };
}

// On import, before the app adds its own: what we stop must not reach them,
// and Chromium calls the listeners on the window in the order they came,
// captured or not. Without the shell they do nothing.
if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPopState, true);
  window.addEventListener("hashchange", onHashChange, true);
  window.addEventListener("pageshow", onPageShow, true);
  window.addEventListener("pointerup", onInput, true);
  window.addEventListener("keydown", onInput, true);
}

function later() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    sync();
  });
}

const entries = () => navigation?.entries() ?? [];

const here = () => navigation?.currentEntry?.index ?? -1;

const isOwn = (entry: Entry | undefined): entry is Entry =>
  entry !== undefined && own.has(entry.key);

const isLeftover = (entry: Entry | undefined) => isOwn(entry) && !held.includes(entry.key);

// The levels that get an entry: a popup only over a page. Over the plain
// content back means the app.
const counted = () => (levels[0]?.layer === "popup" ? [] : levels);

function sync(forward = false) {
  if (!navigation || target !== null) return;
  held = held.slice(0, counted().length);
  // On a leftover: on to an entry of the app's behind it when the person came
  // forward, else down from it. Never from an entry of the app's: added while
  // the page was open, it stays the current one.
  const all = entries();
  let to = here();
  while (forward && isLeftover(all[to])) to++;
  if (!all[to]) to = here();
  while (isLeftover(all[to])) to--;
  const entry = all[to];
  if (entry && to !== here()) {
    travel(navigation, entry.key);
    return;
  }
  const missing = counted().length - held.length;
  if (missing === 0) {
    waiting = false;
    return;
  }
  waiting ||= navigator.userActivation?.isActive === false;
  if (!waiting) push(missing);
}

function push(count: number) {
  try {
    for (let i = 0; i < count; i++) {
      const before = navigation?.currentEntry?.key;
      history.pushState(history.state, "");
      const key = navigation?.currentEntry?.key;
      // Too many at once: the browser added none.
      if (key === undefined || key === before) break;
      own.add(key);
      held.push(key);
    }
  } catch {
    // The same in Safari, which throws.
  }
  // What a new entry cut off is gone for good.
  own = new Set(
    entries()
      .filter(isOwn)
      .map((entry) => entry.key),
  );
  store();
}

function travel(by: Navigation, key: string) {
  target = key;
  const { committed, finished } = by.traverseTo(key);
  // Arrived, `onPopState` clears it. If the app went elsewhere meanwhile, the
  // next tap looks again.
  committed.catch(() => {
    if (target === key) target = null;
    waiting = true;
  });
  finished.catch(() => {});
}

function remember() {
  last = { index: here(), url: location.href, state: history.state };
}

function onEntryChange(event: Event) {
  if ((event as Event & { navigationType: string }).navigationType !== "traverse") remember();
}

function onPopState(event: PopStateEvent) {
  if (!navigation) return;
  const from = last?.index ?? here();
  if (moveAlong()) event.stopImmediatePropagation();
  remember();
  const arrived = target !== null && navigation.currentEntry?.key === target;
  if (arrived) target = null;
  const before = held.length;
  const reached = entries()
    .slice(0, here() + 1)
    .map((entry) => entry.key);
  held = held.filter((key) => reached.includes(key));
  if (here() < from && !arrived) goBack(before - held.length, event.hasUAVisualTransition === true);
  sync(here() > from);
}

// The person went back over the entries of `count` levels: as many close, the
// uppermost first, and at least one where the levels still wait for entries.
function goBack(count: number, seen: boolean) {
  const above = counted().slice(held.length).reverse();
  // A page may take its time to close (a transition) or stay: that shows by
  // the next tap.
  if (above.length > 0) waiting = true;
  for (const level of above.filter((one) => !one.asked).slice(0, Math.max(count, 1))) {
    // It stays, and so does what lies under it.
    if (!level.back(seen)) break;
    level.asked = true;
  }
}

// Between our entries and the one under them the address and the state stay
// as they are: for the app nothing has moved.
function moveAlong(): boolean {
  if (!last) return false;
  const { index, url, state } = last;
  const passed = entries().slice(Math.min(index, here()) + 1, Math.max(index, here()) + 1);
  if (passed.length === 0 || !passed.every(isOwn)) return false;
  const gone = location.href;
  if (url === gone && state === history.state) return true;
  if (new URL(gone).hash !== new URL(url).hash) undone = gone;
  try {
    history.replaceState(state, "", url);
  } catch {
    undone = null;
    return false;
  }
  return true;
}

function onHashChange(event: HashChangeEvent) {
  if (event.newURL === undone) event.stopImmediatePropagation();
  undone = null;
}

// Back from another document, which kept this one as it was, on our way there.
function onPageShow(event: PageTransitionEvent) {
  if (!event.persisted) return;
  target = null;
  sync();
}

function onInput() {
  if (!waiting) return;
  waiting = false;
  for (const level of levels) level.asked = false;
  sync();
}

function stored(): string[] {
  try {
    const keys: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(keys) ? keys.filter((key) => typeof key === "string") : [];
  } catch {
    return [];
  }
}

function store() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...own]));
  } catch {
    // No storage: a reload with a page open leaves its entry behind.
  }
}
