import { createMemo, createSignal, For, Show } from "solid-js";

import { Input } from "~/components/ui/input";
import { found, listed } from "~/lib/groups/subjects";
import type { Category } from "~/lib/groups/tree";
import type { Entry } from "~/lib/model/profile";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";

import { Ruler } from "./ruler";
import { SubjectRow } from "./subject-row";

const text = textsOf(groups);

/** Every subject of a category with every class of it */
export function CategoryView(props: {
  timetable: string;
  entries: Entry[];
  category: Category;
}) {
  const [search, setSearch] = createSignal("");
  const all = createMemo(() => listed(props.category, props.entries));
  const shown = createMemo(() => found(all(), search()));
  return (
    <div class="flex flex-col gap-4 pt-2">
      <Show when={props.category.size !== null}>
        <section class="flex flex-col gap-2">
          <h3 class="text-sm font-medium">{text("groupsOfCategory")}</h3>
          <Ruler timetable={props.timetable} category={props.category} />
        </section>
      </Show>
      <Input
        type="search"
        aria-label={text("searchSubjects")}
        placeholder={text("searchSubjectsExample", {
          example: all()[0]?.name ?? "",
        })}
        autocomplete="off"
        value={search()}
        onValueChange={setSearch}
      />
      <Show
        when={shown().length > 0}
        fallback={
          <p class="text-sm text-muted-foreground">{text("nothingFound")}</p>
        }
      >
        <ul class="-mx-2 flex flex-col gap-0.5">
          <For each={shown()} keyed={({ key }) => key}>
            {(subject) => (
              <SubjectRow
                timetable={props.timetable}
                entries={props.entries}
                subject={subject()}
              />
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
