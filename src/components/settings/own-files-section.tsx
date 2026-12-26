import {
  CalendarDays,
  GraduationCap,
  MapPin,
  Sparkles,
  Trash2,
  Upload,
} from "@lucide/solid";
import { createSignal, Show } from "solid-js";

import { focusQuietly } from "~/lib/ohmtools/last-used";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

import { GROUP, HINT } from "./look";
import {
  loadDates,
  loadDegreePrograms,
  loadLocations,
  takeCatalogDates,
  takeCatalogLocations,
} from "./load-own-files";
import { Row } from "./row";

const text = textsOf(data);

export function OwnFilesSection() {
  const { open } = useApp();
  const { catalog, ownFiles } = useLater();
  const hasDates = () => catalog.sources().datesManual;
  const hasLocations = () => ownFiles.locations() !== null;
  const programs = () => ownFiles.degreePrograms().length;
  let programsRow: HTMLElement | undefined;
  const [isTaking, setTaking] = createSignal(false);
  const takeDates = async () => {
    setTaking(true);
    await takeCatalogDates(catalog);
    setTaking(false);
  };
  return (
    <>
      <div class={GROUP}>
        {/* The same row, so that it keeps the focus as it turns into the way back. */}
        <Row
          icon={CalendarDays}
          label={text(hasDates() ? "useCatalogDates" : "loadDates")}
          note={hasDates() && text("ownFile")}
          disabled={hasDates() && catalog.isIgnored()}
          isBusy={isTaking()}
          onClick={() => void (hasDates() ? takeDates() : loadDates(catalog))}
        />
        <Show when={hasDates()}>
          <Row
            icon={Upload}
            label={text("loadAnotherFile")}
            aria-label={text("loadAnotherDatesFile")}
            onClick={() => void loadDates(catalog)}
          />
        </Show>
        <Row
          icon={MapPin}
          label={text(hasLocations() ? "useCatalogLocations" : "loadLocations")}
          note={hasLocations() && text("ownFile")}
          disabled={hasLocations() && catalog.isIgnored()}
          onClick={() =>
            hasLocations()
              ? takeCatalogLocations(ownFiles)
              : void loadLocations(ownFiles)
          }
        />
        <Show when={hasLocations()}>
          <Row
            icon={Upload}
            label={text("loadAnotherFile")}
            aria-label={text("loadAnotherLocationsFile")}
            onClick={() => void loadLocations(ownFiles)}
          />
        </Show>
        <Row
          ref={(row) => (programsRow = row)}
          icon={GraduationCap}
          label={text(programs() ? "addDegreePrograms" : "loadDegreePrograms")}
          note={programs() > 0 && text("ownFilesCount", { count: programs() })}
          onClick={() => void loadDegreePrograms(open)}
        />
        <Show when={programs()}>
          <Row
            icon={Trash2}
            label={text("removeOwnDegreePrograms")}
            onClick={({ currentTarget }) => {
              // Without any left this row goes, and the focus to the one used before it.
              for (const row of [programsRow!, currentTarget])
                focusQuietly(row);
              open.show({ kind: "ownDegreePrograms" });
            }}
          />
        </Show>
        <Show when={hasDates() || hasLocations() || programs()}>
          <p class={HINT}>{text("ownFilesHint")}</p>
        </Show>
      </div>
      <div class={GROUP}>
        <Row
          icon={Sparkles}
          label={text("skill")}
          onClick={() => open.show({ kind: "skill" })}
        />
        <p class={HINT}>{text("skillHint")}</p>
      </div>
    </>
  );
}
