import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { type Choice, found } from "~/lib/picker/choices";
import { sectionsOf } from "~/lib/picker/rows";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

const text = textsOf(groups);

interface RowOf {
  isPicked: (choice: Choice) => boolean;
  isDisabled: (choice: Choice) => boolean;
  status: (choice: Choice) => string;
  onSwitch: (id: string, isOn: boolean) => void;
}

const isSearched = ({ kind }: Choice) =>
  kind === "catalog" || kind === "profile";

/** Everything that can be picked, by where it comes from */
export function ChoiceList(props: RowOf & { choices: Choice[] }) {
  const { catalog } = useLater();
  const [search, setSearch] = createSignal("");
  const shown = createMemo(() => found(props.choices, search()));
  const sections = createMemo(() => sectionsOf(shown(), text));
  return (
    <>
      <Show when={props.choices.some(isSearched)}>
        <Input
          type="search"
          aria-label={text("searchTimetables")}
          placeholder={text("searchTimetablesExample")}
          autocomplete="off"
          value={search()}
          onValueChange={setSearch}
        />
      </Show>
      <Show when={shown().length > 0}>
        <div class="relative -mx-2 max-h-80 shrink-0 overflow-y-auto px-2 short:max-h-none">
          <For each={sections()} keyed={({ heading }) => heading}>
            {(section) => (
              <section class="not-first:pt-3">
                <Show when={section().heading}>
                  {(heading) => (
                    <h3 class="pb-1 text-xs font-medium wrap-anywhere text-muted-foreground">
                      {heading()}
                    </h3>
                  )}
                </Show>
                <ul>
                  <For each={section().choices} keyed={({ id }) => id}>
                    {(choice) => (
                      <Row
                        choice={choice()}
                        isPicked={props.isPicked}
                        isDisabled={props.isDisabled}
                        status={props.status}
                        onSwitch={props.onSwitch}
                      />
                    )}
                  </For>
                </ul>
              </section>
            )}
          </For>
        </div>
      </Show>
      <Show
        when={props.choices.length > 0}
        fallback={
          <Show when={!catalog.isSearching()}>
            <p class="text-sm text-muted-foreground">{text("noTimetables")}</p>
          </Show>
        }
      >
        <Show when={search().trim() && !shown().some(isSearched)}>
          <p class="text-sm text-muted-foreground">{text("nothingFound")}</p>
        </Show>
      </Show>
    </>
  );
}

function Row(props: RowOf & { choice: Choice }) {
  const name = createUniqueId();
  const status = createUniqueId();
  const isDisabled = () => props.isDisabled(props.choice);
  return (
    <li>
      <label
        class={[
          "-mx-2 flex items-start gap-3 rounded-md px-2 py-1.5",
          isDisabled() ? "" : "hover:bg-accent",
        ]}
      >
        <Checkbox
          class="mt-0.5"
          aria-labelledby={name}
          aria-describedby={status}
          checked={props.isPicked(props.choice)}
          disabled={isDisabled()}
          onCheckedChange={(isOn) =>
            props.onSwitch(props.choice.id, isOn === true)
          }
        />
        <span
          class={[
            "flex min-w-0 flex-col wrap-anywhere",
            isDisabled() ? "opacity-60" : "",
          ]}
        >
          <span id={name} class="text-sm font-medium">
            {props.choice.name}
          </span>
          <span id={status} class="text-xs text-muted-foreground">
            {props.status(props.choice)}
          </span>
        </span>
      </label>
    </li>
  );
}
