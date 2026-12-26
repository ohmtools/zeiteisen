import { type Accessor, createMemo, createSignal } from "solid-js";

import type { Profile } from "~/lib/model/profile";
import { ACTIVE, PROFILES } from "~/lib/storage";

import { language } from "./language";
import { createStored } from "./stored";

export interface Profiles {
  all: Accessor<Profile[]>;
  open: Accessor<Profile>;
  choose: (name: string) => void;
  /** Of the open one */
  change: (next: (profile: Profile) => Profile) => boolean;
}

/** Stand-in until *groups* writes it: reads, chooses and changes, without the rules */
export function createProfiles(): Profiles {
  const stored = createStored(PROFILES);
  const active = createStored(ACTIVE);
  const [name, setName] = createSignal(() => active.value());
  const first: Profile = {
    name: language() === "de" ? "Profil" : "Profile",
    isLocked: false,
    timetables: [],
  };
  const withFirst = (profiles: Profile[]) =>
    profiles.length ? profiles : [first];
  const all = createMemo(() => withFirst(stored.value()));
  const open = createMemo(
    () => all().find((one) => one.name === name()) ?? all()[0],
  );
  return {
    all,
    open,
    choose: (name) => {
      setName(name);
      active.change(() => name);
    },
    change: (next) => {
      const { name } = open();
      return stored.change((profiles) =>
        withFirst(profiles).map((one) => (one.name === name ? next(one) : one)),
      );
    },
  };
}
