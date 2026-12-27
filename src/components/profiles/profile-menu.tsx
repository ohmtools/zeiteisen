import { Check, Copy, Import, Lock, Pencil, Plus, Trash2 } from "@lucide/solid";
import { For, Show } from "solid-js";

import { ProfileExport } from "~/components/export/profile-export";
import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { SmallButton } from "~/components/small-button";
import { Button } from "~/components/ui/button";
import type { Profile } from "~/lib/model/profile";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

import { useRemoving } from "./removing";

const text = textsOf(groups);

export function ProfileMenu() {
  const { open, profiles } = useApp();
  const menu = open.popupOf("profiles");
  return (
    <PopupPopover
      open={menu.isOpen()}
      onOpenChange={(isOpen) => !isOpen && open.hide()}
      anchor={menu.last()?.anchor}
      align="start"
      title={text("profiles")}
      class="gap-3 compact:w-80"
    >
      <ul class="-mx-2 flex flex-col compact:relative compact:shrink-0 compact:max-h-[min(20rem,40dvh)] compact:overflow-y-auto">
        <For each={profiles.all()} keyed={({ name }) => name}>
          {(profile) => <Row profile={profile()} />}
        </For>
      </ul>
      <div class="flex flex-wrap gap-2 *:min-w-0 *:flex-1 *:basis-32">
        <Button
          variant="secondary"
          onClick={() => open.show({ kind: "picker" })}
        >
          <Plus />
          {text("newProfile")}
        </Button>
        <Button
          variant="secondary"
          onClick={() => open.show({ kind: "import" })}
        >
          <Import />
          {text("importProfile")}
        </Button>
      </div>
      <section class="flex flex-col gap-2 border-t pt-3">
        <h3 class="text-xs wrap-anywhere text-muted-foreground">
          {text("exportNamed", { name: profiles.open().name })}
        </h3>
        <ProfileExport />
      </section>
    </PopupPopover>
  );
}

function Row(props: { profile: Profile }) {
  const { open, profiles } = useApp();
  const { removeProfile } = useRemoving();
  const name = () => props.profile.name;
  const isOpen = () => profiles.open().name === name();
  return (
    <li class="flex flex-wrap items-center gap-0.5 px-1">
      <Button
        variant="ghost"
        class="min-w-[min(8rem,100%)] flex-1 justify-start px-1.5"
        aria-current={isOpen() ? "true" : undefined}
        onClick={() => {
          profiles.choose(name());
          open.hide();
        }}
      >
        <Check class={isOpen() ? "" : "invisible"} />
        <span class="truncate">{name()}</span>
        <Show when={props.profile.isLocked}>
          <Lock
            class="text-muted-foreground"
            role="img"
            aria-label={text("locked")}
          />
        </Show>
      </Button>
      <div class="ml-auto flex gap-0.5">
        <SmallButton
          name={text("renameNamed", { name: name() })}
          disabled={props.profile.isLocked}
          onClick={() =>
            open.show({
              kind: "renameProfile",
              about: { profile: name(), isChange: true },
            })
          }
        >
          <Pencil />
        </SmallButton>
        <SmallButton
          name={text("duplicateNamed", { name: name() })}
          onClick={() =>
            open.show({ kind: "duplicateProfile", about: { profile: name() } })
          }
        >
          <Copy />
        </SmallButton>
        <SmallButton
          name={text("deleteNamed", { name: name() })}
          disabled={props.profile.isLocked}
          onClick={() => {
            open.hide();
            removeProfile(name());
          }}
        >
          <Trash2 />
        </SmallButton>
      </div>
    </li>
  );
}
