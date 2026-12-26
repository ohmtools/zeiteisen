import { type Accessor, createRoot, createSignal, onCleanup } from "solid-js";

import { onOtherText, onReplaced, readText, storeTogether } from "~/lib/device";
import { shared } from "~/lib/shared";
import { CATALOG_KEY, type Form } from "~/lib/storage-first";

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
const without = (key: string, texts: Texts): Texts =>
  Object.fromEntries(Object.entries(texts).filter(([one]) => one !== key));
const isHeld = (key: string) => held.some((texts) => key in texts);

/** Whether a reload would lose any of it: the catalog's files are a copy, and come again. */
const isLoss = (texts: Texts) =>
  Object.keys(texts).some((key) => key !== CATALOG_KEY);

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
  const isStored = storeTogether(texts);
  hold(
    isStored
      ? others.filter((texts) => !storeTogether(texts))
      : [...others, texts],
  );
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

  const take = (found: string | null) => {
    text = found;
    if (isHeld(key)) {
      setRefusing(false);
      hold(
        held
          .map((texts) => without(key, texts))
          .filter((texts) => Object.keys(texts).length > 0),
      );
    }
    show(shared(now, adopt(now, read(found))));
  };
  const look = () => {
    const found = readText(key);
    if (found !== text) take(found);
  };
  onCleanup(onOtherText(key, look));
  /** Only from the first refused write on: no start waits for it. */
  let stopHearing: (() => void) | undefined;
  onCleanup(() => stopHearing?.());

  const step = (change: (now: T) => T): Step => {
    look();
    const next = change(now);
    const written = write(next);
    return {
      key,
      text: written,
      isChange: next !== now || isHeld(key),
      settle: (isStored) => {
        if (isStored) text = written;
        else stopHearing ??= onReplaced(key, () => take(readText(key)));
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
