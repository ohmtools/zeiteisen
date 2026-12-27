import { type Accessor, createMemo, createSignal } from "solid-js";

import { type About, isStillThere } from "~/lib/about";
import type { Backup } from "~/lib/files/backup";
import type { Grid } from "~/lib/grid/grid";
import {
  type OpenAllDay,
  type OpenDetails,
  type Page,
  stillOpen,
} from "~/lib/grid/opened";
import type { Module } from "~/lib/model/degree-programs";
import type { Profile, Timetable } from "~/lib/model/profile";
import type { ClassPiece } from "~/lib/notes/read";
import { createArea, createPanels } from "~/lib/ohmtools/open-state";
import type { WidthRange } from "~/lib/ohmtools/panel-width";
import { currentStep } from "~/lib/ohmtools/steps";
import { GROUPS_WIDTH_KEY, NOTES_WIDTH_KEY } from "~/lib/storage-first";

export type PanelName = "groups" | "notes";
/** For the panels, and for the room they have before they are there */
export const PANEL_COLUMNS: Record<
  PanelName,
  { storageKey: string; width: WidthRange }
> = {
  groups: { storageKey: GROUPS_WIDTH_KEY, width: { min: 300, max: 560 } },
  notes: { storageKey: NOTES_WIDTH_KEY, width: { min: 300, max: 640 } },
};
type SettingsSection = "general" | "ownFiles" | "catalog" | "backup" | "about";

/** A file that was read, and its name without the ending */
interface DegreeProgramFile {
  name: string;
  modules: Module[];
}

/**
 * Every popup and dialog of the app, one at a time; its owner adds it here and shows it in `Later.tsx`.
 * `about`: once that is gone, the popup is closed for good.
 */
export type Popup = { about?: About } & (
  | { kind: "profiles"; anchor: Element }
  | { kind: "renameProfile"; about: About }
  | { kind: "duplicateProfile"; about: About }
  | { kind: "manageTimetable"; about: About & { timetable: string } }
  /** With `about` (and `isChange`) timetables for this profile, without it a new profile */
  | { kind: "picker"; onStored?: () => void }
  // The grid's: they follow what it shows
  | OpenDetails
  | OpenAllDay
  /** The weeks, at the button that names the shown one */
  | { kind: "calendar"; anchor: Element }
  /** What the degree program says of a class */
  | { kind: "module"; about: Required<About> }
  | { kind: "import"; link?: string }
  // The settings' own, above them
  | { kind: "degreeProgramNames"; files: DegreeProgramFile[] }
  | { kind: "ownDegreePrograms" }
  | { kind: "skill" }
  | { kind: "catalogAddress" }
  | { kind: "loadBackup"; backup: Backup }
  | { kind: "deleteData" }
  | { kind: "debugInfo" }
  /** Whoever gets the link needs these along with it. */
  | { kind: "sendFiles"; about: About; link: string; timetables: Timetable[] }
  | { kind: "calendarSpan"; about: About }
  // The insert bar's of the notes
  | { kind: "notesLink" }
  | { kind: "notesClass" }
  /** A link that leads nowhere here: `at` finds it in the reading view, `text` are the notes as it was pressed. */
  | {
      kind: "notesNotice";
      text: string;
      piece: ClassPiece;
      at: { line: number; piece: number };
      anchor: Element;
    }
  /**
   * The form: for a new class or, with `entry`, for one there is. It asks first by itself. `onStored` puts
   * the focus where the stored class is now, or where a deleted one was; without it, back to the opener.
   */
  | {
      kind: "lesson";
      about: About & { timetable: string; isChange: true };
      isAgreed?: boolean;
      onStored?: (lesson?: { timetable: string; place: number }) => void;
    }
  | { kind: "copy"; about: Required<About> }
  /** What the catalog has for this timetable. `onStored`: the focus, as the button of the update is gone */
  | {
      kind: "update";
      about: About & { timetable: string };
      onStored?: () => void;
    }
);
export type PopupKind = Popup["kind"];
export type PopupOf<Kind extends PopupKind> = Extract<Popup, { kind: Kind }>;

export function createOpen(options: {
  /** At the start: then no panel is open. */
  isFirstVisit: boolean;
  profiles: Accessor<Profile[]>;
  /** What the grid shows just now */
  shown: Accessor<{ page: Page; grid: Grid }>;
}) {
  const panels = createPanels<PanelName>({
    open: currentStep() === "wide" && !options.isFirstVisit ? ["notes"] : [],
  });
  const settings = createArea<SettingsSection>();

  const [popup, setPopup] = createSignal<Popup | undefined>((shown) => {
    // Read in any case: what is opened later has to follow them, too.
    const profiles = options.profiles();
    const onGrid = options.shown();
    if (shown?.kind === "details" || shown?.kind === "allDay")
      return stillOpen(shown, onGrid);
    return shown?.about && !isStillThere(shown.about, profiles)
      ? undefined
      : shown;
  });

  return {
    panels,
    settings,
    popup,
    show: (popup: Popup) => void setPopup(() => popup),
    hide: () => void setPopup(undefined),
    /** For the part that shows this kind */
    popupOf<Kind extends PopupKind>(kind: Kind) {
      const now = createMemo(() => {
        const shown = popup();
        return shown?.kind === kind ? (shown as PopupOf<Kind>) : undefined;
      });
      return {
        isOpen: () => now() !== undefined,
        /** What it is about, also while it still moves out */
        last: createMemo<PopupOf<Kind> | undefined>((last) => now() ?? last),
      };
    },
  };
}

export type Open = ReturnType<typeof createOpen>;
