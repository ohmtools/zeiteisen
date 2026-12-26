import { type Accessor, createRoot, createSignal, onCleanup } from "solid-js";

import { onOtherText, readText, storeTogether } from "~/lib/device";
import { shared } from "~/lib/shared";
import type { Form } from "~/lib/storage";

/** One of several changes that are stored together or not at all */
export interface Step {
  key: string;
  text: string;
  isChange: boolean;
  settle: (isStored: boolean) => void;
}

export interface Stored<T> {
  value: Accessor<T>;
  /**
   * Works on what is stored now; who returns the same changes nothing. `false`: the browser refused. Then
   * the change holds in this tab, until a write works or another tab stores the same key.
   */
  change: (next: (now: T) => T) => boolean;
  /** The same as a part of `changeTogether` */
  step: (next: (now: T) => T) => Step;
  isRefused: Accessor<boolean>;
}

const [unstored, setUnstored] = createRoot(() =>
  createSignal<ReadonlySet<string>>(new Set()),
);
/** Something is in this tab only: it must not be loaded anew by itself. */
export const hasUnstored = () => unstored().size > 0;

const [isRefusing, setRefusing] = createRoot(() => createSignal(false));
/** The last write was refused. It is said once, each time this begins. */
export { isRefusing };

const mark = (key: string, isStored: boolean) =>
  void setUnstored((keys) =>
    keys.has(key) !== isStored
      ? keys
      : new Set(
          isStored ? [...keys].filter((one) => one !== key) : [...keys, key],
        ),
  );

/** After the person's first own change, not at the start: Firefox asks. */
let isAskedToKeep = false;
function askToKeep() {
  if (isAskedToKeep || !navigator.userActivation?.hasBeenActive) return;
  isAskedToKeep = true;
  void navigator.storage?.persist?.().catch(() => {});
}

/** Several values at once: all of them are stored or none. */
export function changeTogether(...steps: Step[]): boolean {
  const changes = steps.filter(({ isChange }) => isChange);
  if (!changes.length) return true;
  const isStored = storeTogether(
    Object.fromEntries(changes.map(({ key, text }) => [key, text])),
  );
  for (const { settle } of changes) settle(isStored);
  setRefusing(!isStored);
  if (isStored) askToKeep();
  return isStored;
}

/** What stands under a key, as a signal. What only was read is never written. */
export function createStored<T>({ key, read, write }: Form<T>): Stored<T> {
  // Signals follow later: a second change of the same press builds on these.
  let text = readText(key);
  let now = read(text);
  const [value, setValue] = createSignal(() => now);
  const show = (next: T) => {
    now = next;
    setValue(() => next);
  };

  const look = () => {
    const found = readText(key);
    if (found === text) return;
    text = found;
    if (unstored().has(key)) setRefusing(false);
    mark(key, true);
    show(shared(now, read(found)));
  };
  onCleanup(onOtherText(key, look));

  const step = (change: (now: T) => T): Step => {
    look();
    const next = change(now);
    const written = write(next);
    return {
      key,
      text: written,
      isChange: next !== now,
      settle: (isStored) => {
        if (isStored) text = written;
        mark(key, isStored);
        show(next);
      },
    };
  };
  return {
    value,
    change: (next) => changeTogether(step(next)),
    step,
    isRefused: () => unstored().has(key),
  };
}
