import { FilePlus, Sparkles, Upload } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { createMemo, createSignal, flush, For, Show } from "solid-js";

import { callOff } from "~/components/call-off";
import { hideMissed } from "~/components/late-popup";
import { Button } from "~/components/ui/button";
import { readTimetable } from "~/lib/files/own-files";
import { messageOfRefusal } from "~/lib/files/reading";
import { pickFiles } from "~/lib/import/pick-files";
import type { Added } from "~/lib/picker/choices";
import { late } from "~/lib/ohmtools/late";
import groups from "~/lib/texts/groups.json";
import model from "~/lib/texts/model.json";
import { textsOf } from "~/state/language";

const text = textsOf(groups);
const sayModel = textsOf(model);

const skill = late(() => import("~/components/settings/skill-dialog"));

type Refused = ReturnType<typeof messageOfRefusal>;

export function AddHere(props: {
  isDisabled: boolean;
  isStillOpen: () => boolean;
  onAdd: (added: Added[]) => void;
}) {
  /** Over the picker, which keeps what was typed and picked. */
  const [isSkillOpen, setSkillOpen] = createSignal(false);
  const closeSkill = () => void setSkillOpen(false);
  const isMissing = () => isSkillOpen() && !skill();
  hideMissed(isMissing, closeSkill);
  callOff(isMissing, closeSkill);
  let reasons: HTMLDivElement | undefined;
  let count = 0;
  const nextId = () => `added ${count++}`;
  /** It moves out, too. */
  const skillWasOpen = createMemo<boolean>((before) => before || isSkillOpen());
  const [refused, setRefused] = createSignal<Refused[]>([]);

  const upload = async () => {
    const files = await pickFiles(".timetable", { several: true });
    if (!props.isStillOpen()) return;
    const nameless = text("newTimetableName");
    const read = files.map(({ name, text }) => ({
      name,
      reading: readTimetable(name, text, nameless),
    }));
    setRefused(
      read.flatMap(({ name, reading }) =>
        "refusal" in reading
          ? [messageOfRefusal(name, reading.refusal, sayModel)]
          : [],
      ),
    );
    props.onAdd(
      read.flatMap(({ reading }) =>
        "value" in reading
          ? [{ kind: "file" as const, id: nextId(), ...reading.value }]
          : [],
      ),
    );
    flush();
    if (refused().length > 0) reasons?.scrollIntoView({ block: "nearest" });
  };

  return (
    <>
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={props.isDisabled}
          onClick={() =>
            props.onAdd([
              { kind: "empty", id: nextId(), name: text("newTimetableName") },
            ])
          }
        >
          <FilePlus />
          {text("emptyTimetable")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={props.isDisabled}
          onClick={() => void upload()}
        >
          <Upload />
          {text("uploadFile")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={props.isDisabled}
          onClick={() => setSkillOpen(true)}
        >
          <Sparkles />
          {text("createWithAI")}
        </Button>
      </div>
      <Show when={skillWasOpen()}>
        <Dynamic
          component={skill()?.SkillDialog}
          isOpen={isSkillOpen()}
          onClose={closeSkill}
        />
      </Show>
      <Show when={refused().length > 0}>
        <div
          role="alert"
          ref={(div) => void (reasons = div)}
          class="scroll-mb-4"
        >
          <ul class="flex flex-col gap-2 text-sm wrap-anywhere text-destructive">
            <For each={refused()}>
              {({ text, details }) => (
                <li>
                  <p>{text}</p>
                  <Show when={details}>
                    <p class="text-xs">{details}</p>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>
    </>
  );
}
