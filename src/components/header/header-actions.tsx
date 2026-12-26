import { Layers, Lock, LockOpen, Settings, StickyNote } from "@lucide/solid";
import { Show } from "solid-js";

import { IconButton } from "~/components/ohmtools/icon-button";
import { createStep } from "~/lib/ohmtools/steps";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(header);

/** Its name says what a press does: a pressed state beside it would say the opposite. */
export function LockButton() {
  const { profiles } = useApp();
  const isLocked = () => profiles.open().isLocked;
  return (
    <IconButton
      name={text(isLocked() ? "unlockProfile" : "lockProfile")}
      variant="ghost"
      class={isLocked() ? "bg-accent" : ""}
      onClick={() =>
        void profiles.change((profile) => ({
          ...profile,
          isLocked: !profile.isLocked,
        }))
      }
    >
      <Show when={isLocked()} fallback={<LockOpen />}>
        <Lock />
      </Show>
    </IconButton>
  );
}

export function SettingsButton() {
  const { settings } = useApp().open;
  return (
    <IconButton
      name={text("settings")}
      variant="ghost"
      aria-pressed={settings.open() ? "true" : "false"}
      onClick={settings.toggle}
    >
      <Settings />
    </IconButton>
  );
}

export function HeaderActions() {
  const { panels } = useApp().open;
  const step = createStep();
  return (
    <>
      <Show when={step() === "narrow"}>
        <LockButton />
      </Show>
      <IconButton
        {...panels.button("groups")}
        name={text("groups")}
        variant="ghost"
      >
        <Layers />
      </IconButton>
      <IconButton
        {...panels.button("notes")}
        name={text("notes")}
        variant="ghost"
        aria-keyshortcuts={step() === "narrow" ? undefined : "n"}
      >
        <StickyNote />
      </IconButton>
      <SettingsButton />
    </>
  );
}
