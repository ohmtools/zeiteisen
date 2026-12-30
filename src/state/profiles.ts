import {
  type Accessor,
  createMemo,
  createSignal,
  onSettled,
  untrack,
} from "solid-js";

import { readText, storeTogether } from "~/lib/device";
import type { Profile } from "~/lib/model/profile";
import {
  adopted,
  changed,
  chosen,
  emptyProfile,
  type Held,
  lockToggled,
  openIn,
  type Step,
} from "~/lib/profiles/held";
import { ACTIVE, PROFILES } from "~/lib/storage-first";
import header from "~/lib/texts/header.json";

import { textsOf } from "./language";
import { changeTogether, createStored, heldText } from "./stored";

const text = textsOf(header);

type Change = (profile: Profile) => Profile;

export interface Profiles {
  /** At least one */
  all: Accessor<Profile[]>;
  /** Another tab may have another one open. */
  open: Accessor<Profile>;
  choose: (name: string) => void;
  /**
   * The open one, unless it is locked. Who returns the same profile changes nothing. `false`: nothing was done;
   * what the browser refuses to store is done all the same.
   */
  change: (change: Change) => boolean;
  /** The same for one that need not be open. `false`, too, if it is gone */
  changeIn: (name: string, change: Change) => boolean;
  toggleLock: () => void;
  /**
   * For all of `lib/profiles/steps.ts`. What was and what is, to undo it, and whether the browser stored it;
   * `undefined`: nothing was done.
   */
  apply: (
    step: Step,
  ) => { before: Held; after: Held; isStored: boolean } | undefined;
}

export function createProfiles(): Profiles {
  const first = untrack(() => emptyProfile(text("defaultProfileName")));
  const withFirst = (profiles: Profile[]) =>
    profiles.length ? profiles : [first];
  // A new device gets it at once. What cannot be read stays as it is until the first change.
  onSettled(() => {
    if (readText(PROFILES.key) === null)
      storeTogether({
        [PROFILES.key]: PROFILES.write([first]),
        [ACTIVE.key]: ACTIVE.write(first.name),
      });
  });

  // Signals follow later: a second change of the same press builds on this.
  const active = createStored(ACTIVE);
  let name = untrack(active.value);
  const [shown, setShown] = createSignal(name);
  const show = (next: string | null) => {
    name = next;
    setShown(next);
  };
  const held = (stored: Profile[]): Held => {
    const profiles = withFirst(stored);
    return { profiles, open: openIn(profiles, name).name };
  };

  const stored = createStored(PROFILES, (before, found) => {
    const now = adopted(held(before), withFirst(found));
    show(now.open);
    // A name that the browser refused would be stored later although no profile has it any more.
    if (heldText(ACTIVE.key) !== readText(ACTIVE.key))
      active.change(() => now.open);
    return found.length ? now.profiles : found;
  });

  const apply: Profiles["apply"] = (step) => {
    const done: { before?: Held; after?: Held } = {};
    const profiles = stored.step((now) => {
      const before = held(now);
      const after = step(before);
      Object.assign(done, { before, after });
      return after && after.profiles !== before.profiles ? after.profiles : now;
    });
    const { before, after } = done;
    if (!before || !after) return;
    show(after.open);
    // Together, so that the stored name is always that of a stored profile.
    const isStored = changeTogether(
      profiles,
      active.step(() => after.open),
    );
    return { before, after, isStored };
  };
  const all = createMemo(() => withFirst(stored.value()));
  const open = createMemo(() => openIn(all(), shown()));
  return {
    all,
    open,
    choose: (name) => void apply(chosen(name)),
    change: (change) =>
      apply((now) => changed(now.open, change)(now)) !== undefined,
    changeIn: (name, change) => apply(changed(name, change)) !== undefined,
    toggleLock: () => void apply((now) => lockToggled(now.open)(now)),
    apply,
  };
}
