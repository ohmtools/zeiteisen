import { type Accessor, createRoot, createSignal, onCleanup } from "solid-js";

import { onOtherText, onReplaced, readText, storeTogether } from "~/lib/device";
import { shared } from "~/lib/shared";
import { ACTIVE, CATALOG_KEY, type Form, PROFILES } from "~/lib/storage-first";

/** One of several changes that are stored together or not at all */
export interface Step {
  key: string;
  text: string;
  isChange: boolean;
  settle: (isStored: boolean) => void;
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

/** By key: `look` for what another tab has stored, `take` what is stored, `note` what this tab has stored */
const readers = new Map<
  string,
  { look: () => void; take: () => void; note: (text: string) => void }
>();
const store = (texts: Texts) => {
  const isStored = storeTogether(texts);
  if (isStored)
    for (const [key, text] of Object.entries(texts))
      readers.get(key)?.note(text);
  return isStored;
};
const refusedOf = (groups: readonly Texts[]) =>
  groups.filter((texts) => !store(texts));

/** Before a refused change is tried again: it must not go over what another tab has stored since. */
const lookAtHeld = () => {
  for (const key of held.flatMap(Object.keys)) readers.get(key)?.look();
};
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

/** Shows what is stored under these keys now, without a reload. */
export const takeStored = (keys: string[]) => {
  for (const key of keys) readers.get(key)?.take();
};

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
  for (const { settle } of changes) settle(isStored);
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
  // Signals follow later: a second change of the same press builds on these.
  let text = readText(key);
  let now = read(text);
  const [value, setValue] = createSignal(() => now);
  const show = (next: T) => {
    now = next;
    setValue(() => next);
  };

  const take = () => {
    text = readText(key);
    // What was to be stored together goes together.
    const gone = held.filter((texts) => key in texts);
    if (gone.length) {
      hold(held.filter((texts) => !gone.includes(texts)));
      setRefusing((before) => before && held.some(isLoss));
    }
    show(shared(now, adopt(now, read(text))));
    for (const other of gone.flatMap(Object.keys))
      if (other !== key) readers.get(other)?.take();
  };
  const look = () => {
    const found = readText(key);
    if (found === text) return;
    // Another tab only opened another profile: the changes held here stay, and this tab's name with them.
    if (
      key === ACTIVE.key &&
      held.some((texts) => key in texts && PROFILES.key in texts)
    )
      text = found;
    else take();
  };
  readers.set(key, { look, take, note: (stored) => (text = stored) });
  onCleanup(onOtherText(key, look));
  /** Only from the first refused write on: no start waits for it. */
  let stopHearing: (() => void) | undefined;
  onCleanup(() => stopHearing?.());

  const step = (change: (now: T) => T): Step => {
    lookAtHeld();
    look();
    const next = change(now);
    return {
      key,
      text: write(next),
      isChange: next !== now || isHeld(key),
      settle: (isStored) => {
        if (!isStored) stopHearing ??= onReplaced(key, take);
        show(next);
      },
    };
  };
  return {
    value,
    latest: () => {
      look();
      return now;
    },
    change: (next) => changeTogether(step(next)),
    step,
    isRefused: () => unstored().some((texts) => key in texts),
  };
}
