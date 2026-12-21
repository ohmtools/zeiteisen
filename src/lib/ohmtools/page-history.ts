// ohmtools/design: shadcn/src/lib/ohmtools/page-history.ts (copied by `ohmtools-design add`, do not edit)

// The browser's back button or gesture on a page of its own (a panel on
// phones, the settings, a long dialog: specs/app-shell.md, "Back"). To the
// browser an app is one page, so back left the app instead of the page. Every
// open level (the page, a panel's sub view or a section of the settings on it,
// a dialog's page over both) reports here (`useBack` in `app-shell.tsx`) and
// gets one history entry; back then does what the level's back arrow does.
// The number of our entries up to the current one always follows the number
// of open levels:
//
// - A level opens: an entry is added, but only while the browser counts a tap
//   or a key. Browsers skip entries added without one, so a page open on the
//   first render gets its entry with the next tap; until then back leaves the
//   app, as it would anyway.
// - A level closes any other way (its arrow, Escape, the app, a phone turned
//   sideways): its entry is taken back, or the next back press would do
//   nothing. It stays ahead, where "forward" finds it: a page that is closed
//   does not come back that way, so we return from there at once.
// - Both happen after the current task: what closes and opens within one
//   (another panel, StrictMode's second effect) keeps its entry.
//
// Which entries are ours is kept apart from the entries (their keys, in
// `sessionStorage` for a reload): `history.state` is the app's, and an app
// that writes it would wipe our mark. The address is the app's too. Apps keep
// their state in it (`replaceState` on every change), so the entry a page
// leaves often has a newer address than the one it returns to: that address
// moves along, and the `hashchange` the browser fires for the old one never
// reaches the app, which would load its old state from it.
//
// Needs the Navigation API, the only way to know the address of an entry
// already left. Without it (Safari before 26.2, Firefox before 147) nothing
// happens here and back leaves the app, as it always did.

type Entry = { key: string; url: string | null; index: number };
type Navigation = EventTarget & {
  readonly currentEntry: Entry | null;
  entries: () => Entry[];
  traverseTo: (key: string) => { committed: Promise<unknown>; finished: Promise<unknown> };
};

// From the bottom up, whatever order they open in.
const LAYERS = ["page", "sub", "dialog"] as const;
export type Layer = (typeof LAYERS)[number];

// `seen`: the browser has shown the way back itself (a swipe).
type Back = (seen: boolean) => void;

type Level = { layer: Layer; back: Back; asked: boolean };

const STORAGE_KEY = "ohmtools.pages";

// The open levels, the lowest first.
const levels: Level[] = [];
// The keys of the entries added here, also of those now ahead.
let own = new Set<string>();
let navigation: Navigation | undefined;
let queued = false;
// Entries wait for the next tap or key.
let waiting = false;
// The entry we are on our way back to.
let target: string | null = null;
// The entry just left by going back or forward.
let left: { index: number; url: string | null } | null = null;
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
  navigation = (window as unknown as { navigation?: Navigation }).navigation;
  // `null` where there is no history of our own (a sandboxed frame).
  if (!navigation?.currentEntry) navigation = undefined;
  if (!navigation) return () => {};
  const until = new AbortController();
  const { signal } = until;
  // Captured, so before the app's own listeners on the window.
  const first = { signal, capture: true };
  navigation.addEventListener("currententrychange", onEntryChange, { signal });
  window.addEventListener("popstate", onPopState, first);
  window.addEventListener("hashchange", onHashChange, first);
  window.addEventListener("pointerup", onInput, first);
  window.addEventListener("keydown", onInput, first);
  own = new Set([...own, ...stored()]);
  // Reloaded on one of our entries: its page may be closed now.
  later();
  return () => {
    until.abort();
    navigation = undefined;
  };
}

function later() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    sync();
  });
}

const here = () => navigation?.currentEntry?.index ?? -1;

const isOwn = (entry: Entry | undefined) => entry !== undefined && own.has(entry.key);

// How many of our entries lie up to the current one.
const held = () => (navigation?.entries() ?? []).slice(0, here() + 1).filter(isOwn).length;

function sync() {
  if (!navigation || target !== null) return;
  const missing = levels.length - held();
  if (missing === 0) {
    waiting = false;
  } else if (missing > 0) {
    waiting ||= navigator.userActivation?.isActive === false;
    if (!waiting) push(missing);
  } else {
    leave(-missing);
  }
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
    }
  } catch {
    // The same in Safari, which throws.
  }
  // What a new entry cut off is gone for good.
  own = new Set((navigation?.entries() ?? []).filter(isOwn).map((entry) => entry.key));
  store();
}

// Goes back over `count` of our entries. Never over one of the app's: added
// while the page was open, it lies on top of ours and stays the current one;
// once the person goes back from there, our turn comes.
function leave(count: number) {
  const entries = navigation?.entries() ?? [];
  let to = here();
  for (let i = 0; i < count && isOwn(entries[to]); i++) to--;
  const entry = entries[to];
  if (!navigation || !entry || to === here()) return;
  target = entry.key;
  const { committed, finished } = navigation.traverseTo(entry.key);
  const failed = () => {
    target = null;
  };
  // Arrived, `onPopState` clears it.
  committed.catch(failed);
  finished.catch(() => {});
}

function onEntryChange(event: Event) {
  const { navigationType, from } = event as Event & { navigationType: string; from: Entry };
  if (navigationType === "traverse") left = { index: from.index, url: from.url };
}

function onPopState(event: PopStateEvent) {
  keepAddress();
  const arrived = target !== null && navigation?.currentEntry?.key === target;
  if (arrived) target = null;
  const closing = arrived ? [] : levels.slice(held());
  if (closing.length === 0) {
    sync();
    return;
  }
  // The person went back. A page may take its time to close (a transition)
  // or stay (a dialog without a Cancel): that shows by the next tap.
  waiting = true;
  for (const level of closing.reverse()) {
    if (level.asked) continue;
    level.asked = true;
    level.back(event.hasUAVisualTransition === true);
  }
}

// Between our entries and the one under them the address stays as it is.
function keepAddress() {
  const from = left;
  left = null;
  if (!from?.url || from.url === location.href) return;
  const [low, high] = [from.index, here()].sort((a, b) => a - b) as [number, number];
  const passed = (navigation?.entries() ?? []).slice(low + 1, high + 1);
  if (low < 0 || !passed.every(isOwn)) return;
  const gone = location.href;
  if (new URL(gone).hash !== new URL(from.url).hash) undone = gone;
  try {
    history.replaceState(history.state, "", from.url);
  } catch {
    undone = null;
  }
}

function onHashChange(event: HashChangeEvent) {
  if (event.newURL === undone) event.stopImmediatePropagation();
  undone = null;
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
