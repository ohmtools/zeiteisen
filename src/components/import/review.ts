import { type Accessor, createMemo, createSignal } from "solid-js";

import type { TimetableFile } from "~/lib/files/own-files";
import { belongsTo, canImport, rowsOf } from "~/lib/import/rows";
import { findingIn } from "~/lib/links/importing";
import type { Linked } from "~/lib/links/linked";
import { numbered } from "~/lib/model/naming";
import type { Profile } from "~/lib/model/profile";
import { judged } from "~/lib/profiles/names";
import groups from "~/lib/texts/groups.json";
import header from "~/lib/texts/header.json";
import model from "~/lib/texts/model.json";
import type { CatalogState } from "~/state/catalog";
import { textsOf } from "~/state/language";

const text = textsOf(groups);
const sayHeader = textsOf(header);
const sayModel = textsOf(model);

/** What becomes of a link's timetables: what is found of them, which are wanted, and under which name */
export function createReview(
  linked: Linked[],
  {
    profiles,
    catalog,
  }: {
    /** They must not follow what the import itself brings. */
    profiles: Accessor<Profile[]>;
    catalog: Pick<
      CatalogState,
      "index" | "isOnline" | "isSearching" | "isIgnored"
    >;
  },
) {
  const taken = createMemo(() => profiles().map(({ name }) => name));
  const proposed = createMemo(() =>
    numbered(sayHeader("defaultProfileName"), taken()),
  );
  const [typed, setName] = createSignal<string>();
  const name = () => typed() ?? proposed();
  const judgedName = createMemo(() =>
    judged(name(), taken(), sayModel, { taken: text("profileNameTaken") }),
  );

  const [added, setAdded] = createSignal<TimetableFile[]>([]);
  const [left, setLeft] = createSignal<ReadonlySet<number>>(new Set<number>());
  // What the catalog lists cannot be fetched without a connection.
  const find = createMemo(() =>
    findingIn(profiles(), added(), catalog.isOnline() ? catalog.index() : null),
  );
  const rows = createMemo(() =>
    rowsOf(linked, {
      find: find(),
      isSearching: catalog.isOnline() && catalog.isSearching(),
      left: left(),
    }),
  );
  const isMissing = createMemo(() =>
    rows().some(({ source }) => source === "missing"),
  );

  return {
    name,
    setName,
    judgedName,
    rows,
    isMissing,
    /** Some may be there as soon as the device is online again. */
    isMissingOffline: createMemo(
      () => isMissing() && !catalog.isOnline() && !catalog.isIgnored(),
    ),
    canImport: () => canImport(rows()) && judgedName().isUsable,
    choose: (place: number, isWanted: boolean) =>
      setLeft((now) => {
        const next = new Set(now);
        if (isWanted) next.delete(place);
        else next.add(place);
        return next;
      }),
    /** `false`: the link names no such timetable. */
    add(file: TimetableFile) {
      const belongs = belongsTo(linked, file.lessons);
      if (belongs) setAdded((now) => [...now, file]);
      return belongs;
    },
  };
}

export type Review = ReturnType<typeof createReview>;
