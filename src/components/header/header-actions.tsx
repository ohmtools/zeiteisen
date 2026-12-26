import { Layers, Lock, LockOpen, Settings, StickyNote } from "@lucide/solid";
import { Show } from "solid-js";

import { FirstIconButton } from "~/components/first/buttons";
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
    <FirstIconButton
      name={text(isLocked() ? "unlockProfile" : "lockProfile")}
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
    </FirstIconButton>
  );
}

export function SettingsButton() {
  const { settings } = useApp().open;
  return (
    <FirstIconButton
      name={text("settings")}
      aria-pressed={settings.open() ? "true" : "false"}
      onClick={settings.toggle}
    >
      <Settings />
    </FirstIconButton>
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
      <FirstIconButton {...panels.button("groups")} name={text("groups")}>
        <Layers />
      </FirstIconButton>
      <FirstIconButton
        {...panels.button("notes")}
        name={text("notes")}
        aria-keyshortcuts={step() === "narrow" ? undefined : "n"}
      >
        <StickyNote />
      </FirstIconButton>
      <SettingsButton />
    </>
  );
}
