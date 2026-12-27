import {
  Download,
  Link,
  Pencil,
  Plus,
  RefreshCw,
  Unlink,
  WifiOff,
} from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";

import { SmallButton } from "~/components/small-button";
import { Button } from "~/components/ui/button";
import type { Standing } from "~/lib/catalog/state";
import { saveFile } from "~/lib/export/save-file";
import { timetableFile } from "~/lib/files/saved";
import { treeOf } from "~/lib/groups/tree";
import { warningsOf } from "~/lib/groups/warnings";
import type { Timetable } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";

import { CategoryRow } from "./category-row";
import { Hint } from "./hint";
import { focusInGroups, spots } from "./spots";

const text = textsOf({ ...groups, ...common });

const STATUS = {
  own: { icon: Unlink, says: "statusOwn" },
  ignored: { icon: Link, says: "statusIgnored" },
  unreachable: { icon: WifiOff, says: "statusUnreachable" },
  current: { icon: Link, says: "statusCurrent" },
  update: { icon: Link, says: "statusOutdated" },
  loading: { icon: Link, says: "statusLoading" },
  gone: { icon: Unlink, says: "statusGone" },
} as const satisfies Record<Standing, unknown>;

export function TimetableSection(props: { timetable: Timetable }) {
  const { open, profiles } = useApp();
  const { catalog } = useLater();
  const name = () => props.timetable.name;
  const isLocked = () => profiles.open().isLocked;
  const stand = () => catalog.standOf(props.timetable);
  const status = () => STATUS[stand()?.standing ?? "loading"];
  const tree = createMemo(() => treeOf(props.timetable.entries));
  const warnings = createMemo(() =>
    warningsOf(props.timetable, text, language()),
  );
  const about = () => ({ profile: profiles.open().name, timetable: name() });

  return (
    <section class="flex flex-col gap-4 py-6 first:pt-2">
      <div class="flex flex-wrap items-start gap-1">
        <div class="min-w-0 flex-1 basis-40">
          <h3 class="truncate text-sm font-semibold">{name()}</h3>
          <p class="flex gap-1 text-xs text-muted-foreground">
            <Dynamic component={status().icon} class="mt-0.5 size-3 shrink-0" />
            <span class="min-w-0">{text(status().says)}</span>
          </p>
        </div>
        <div class="ml-auto flex gap-1">
          <Show when={!isLocked()}>
            <Show when={stand()?.update}>
              <SmallButton
                name={text("updateAvailable", { name: name() })}
                class="relative"
                onClick={() => {
                  const timetable = name();
                  open.show({
                    kind: "update",
                    about: about(),
                    onStored: () => focusInGroups(spots.manage(timetable)),
                  });
                }}
              >
                <RefreshCw />
                <span class="absolute top-1 right-1 size-2 rounded-full bg-red transition-transform duration-500 ease-move starting:scale-0" />
              </SmallButton>
            </Show>
            <SmallButton
              name={text("manageTimetable", { name: name() })}
              data-spot={spots.manage(name())}
              onClick={() =>
                open.show({
                  kind: "manageTimetable",
                  about: { ...about(), isChange: true },
                })
              }
            >
              <Pencil />
            </SmallButton>
          </Show>
          <SmallButton
            name={text("downloadTimetable", { name: name() })}
            class="-mr-2"
            onClick={() => {
              saveFile(timetableFile(props.timetable));
              toast.success(text("timetableSaved"));
            }}
          >
            <Download />
          </SmallButton>
        </div>
      </div>
      <For each={tree()} keyed={({ size }) => size}>
        {(category) => <CategoryRow timetable={name()} category={category()} />}
      </For>
      <Show when={warnings().length > 0}>
        <ul class="flex flex-col gap-2">
          <For each={warnings()}>
            {(line) => (
              <li>
                <Hint>{line}</Hint>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={!isLocked()}>
        <Button
          variant="outline"
          size="sm"
          class="self-start"
          onClick={() =>
            open.show({ kind: "lesson", about: { ...about(), isChange: true } })
          }
        >
          <Plus />
          {text("addSubject")}
        </Button>
      </Show>
    </section>
  );
}
