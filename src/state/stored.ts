import { type Accessor, createRoot, createSignal, onCleanup } from "solid-js";

import { onOtherText, onReplaced, readText, storeTogether } from "~/lib/device";
import { shared } from "~/lib/shared";
import { ACTIVE, CATALOG_KEY, type Form, PROFILES } from "~/lib/storage-first";

/** One of several changes that are stored together or not at all */
export interface Step {
  key: string;
  text: string;
  isChange: boolean;
  show: () => void;
}

export interface Stored<T> {
  value: Accessor<T>;
  /** What is stored right now, also what this tab was not told of yet. Not for what is shown: follow `value` */
  latest: () => T;
  /**
   * Works on what is stored now; who returns the same changes nothing. `false`: the browser refused. Then
   * the change holds in this tab, until a write works, another tab stores the same key or a backup is loaded.
   */
  change: (next: (now: T) => T) => boolean;
  /** The same as a part of `changeTogether` */
  step: (next: (now: T) => T) => Step;
  isRefused: Accessor<boolean>;
}

type Texts = Readonly<Record<string, string>>;
/** What the browser refused to store, each time what was to be stored together */
let held: readonly Texts[] = [];
const [unstored, setUnstored] = createRoot(() => createSignal(held));
const hold = (texts: readonly Texts[]) => {
  held = texts;
  setUnstored(texts);
};

/** What this tab last found or stored under each key: another text there is another tab's. */
const known = new Map<string, string | null>();
const found = (key: string) => {
  const text = readText(key);
  known.set(key, text);
  return text;
};
const store = (texts: Texts) => {
  const isStored = storeTogether(texts);
  if (isStored)
    for (const [key, text] of Object.entries(texts)) known.set(key, text);
  return isStored;
};
const refusedOf = (groups: readonly Texts[]) =>
  groups.filter((texts) => !store(texts));

/** By key: reads and shows what is stored under it. */
const readers = new Map<string, () => void>();
/** Shows what is stored under these keys, in place of what is held. What was to be stored together goes together. */
export function takeStored(keys: string[]) {
  const gone = held.filter((texts) => keys.some((key) => key in texts));
  if (gone.length) {
    hold(held.filter((texts) => !gone.includes(texts)));
    setRefusing((before) => before && held.some(isLoss));
  }
  for (const key of new Set([...keys, ...gone.flatMap(Object.keys)]))
    readers.get(key)?.();
}
/** Takes what another tab has stored under a key since. */
function look(key: string) {
  if (readText(key) === known.get(key)) return;
  // Another tab only opened another profile: the changes held here stay, and this tab's name with them.
  if (
    key === ACTIVE.key &&
    held.some((texts) => key in texts && PROFILES.key in texts)
  )
    found(key);
  else takeStored([key]);
}
/** Before a refused change is tried again: it must not go over what another tab has stored since. */
const lookAtHeld = () => held.flatMap(Object.keys).forEach(look);
const isHeld = (key: string) => held.some((texts) => key in texts);

/** Whether a reload would lose any of it: the catalog's files are a copy, and come again. */
const isLoss = (texts: Texts) =>
  Object.keys(texts).some((key) => key !== CATALOG_KEY);

/** What the browser refused is tried again, but for these keys. `false`: a reload would still lose some of it. */
export function storeHeld(but: string[]): boolean {
  lookAtHeld();
  hold(refusedOf(held.filter((texts) => !but.some((key) => key in texts))));
  return !held.some(isLoss);
}

let isHearing = false;
/** Only from the first refused write on: no start waits for it. */
function hearReplaced() {
  if (!isHearing) onReplaced(takeStored);
  isHearing = true;
}

/** Something is in this tab only: it must not be loaded anew by itself. */
export const hasUnstored = () => unstored().some(isLoss);

/** What this tab has under a key, stored or not */
export const heldText = (key: string): string | null =>
  held.find((texts) => key in texts)?.[key] ?? readText(key);

const [isRefusing, setRefusing] = createRoot(() => createSignal(false));
/** The last write was refused, and a reload would lose it. It is said once, each time this begins. */
export { isRefusing };

/** After the person's first own change, not at the start: Firefox asks. */
let isAskedToKeep = false;
function askToKeep() {
  if (isAskedToKeep || !navigator.userActivation?.hasBeenActive) return;
  isAskedToKeep = true;
  void navigator.storage?.persist?.().catch(() => {});
}

/** Several values at once: all of them are stored or none, also when there is room again later. */
export function changeTogether(...steps: Step[]): boolean {
  const changes = steps.filter(({ isChange }) => isChange);
  if (!changes.length) return true;
  const isTouched = (texts: Texts) => changes.some(({ key }) => key in texts);
  const texts: Texts = Object.assign(
    {},
    ...held.filter(isTouched),
    Object.fromEntries(changes.map(({ key, text }) => [key, text])),
  );
  const others = held.filter((texts) => !isTouched(texts));
  const isStored = store(texts);
  hold(isStored ? refusedOf(others) : [...others, texts]);
  if (!isStored) hearReplaced();
  for (const { show } of changes) show();
  setRefusing((before) =>
    isLoss(texts) ? !isStored : before && held.some(isLoss),
  );
  if (isStored) askToKeep();
  return isStored;
}

/**
 * What stands under a key, as a signal. What only was read is never written. `adopt` sees what another tab
 * stored before it is shown.
 */
export function createStored<T>(
  { key, read, write }: Form<T>,
  adopt: (before: T, found: T) => T = (_, found) => found,
): Stored<T> {
  // Signals follow later: a second change of the same press builds on this.
  let now = read(found(key));
  const [value, setValue] = createSignal(() => now);
  const show = (next: T) => {
    now = next;
    setValue(() => next);
  };
  readers.set(key, () => show(shared(now, adopt(now, read(found(key))))));
  onCleanup(onOtherText(key, () => look(key)));

  const step = (change: (now: T) => T): Step => {
    lookAtHeld();
    look(key);
    const next = change(now);
    return {
      key,
      text: write(next),
      isChange: next !== now || isHeld(key),
      show: () => show(next),
    };
  };
  return {
    value,
    latest: () => {
      look(key);
      return now;
    },
    change: (next) => changeTogether(step(next)),
    step,
    isRefused: () => unstored().some((texts) => key in texts),
  };
}
