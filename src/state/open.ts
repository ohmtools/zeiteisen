import { type Accessor, createMemo, createSignal } from "solid-js";

import { type About, isStillThere } from "~/lib/about";
import type { Profile } from "~/lib/model/profile";
import { createArea, createPanels } from "~/lib/ohmtools/open-state";
import { currentStep } from "~/lib/ohmtools/steps";

export type PanelName = "groups" | "notes";
export type SettingsSection =
  "general" | "ownFiles" | "catalog" | "backup" | "about";

/**
 * Every popup and dialog of the app, one at a time; its owner adds it here and shows it in `Later.tsx`.
 * `about`: once that is gone, the popup is closed for good.
 */
export type Popup = { about?: About } & (
  | { kind: "profiles"; anchor: Element }
  | { kind: "picker" }
  | { kind: "import"; link?: string }
  /** The form: for a new class or, with `entry`, for one there is. It asks first by itself. */
  | { kind: "lesson"; about: AboutLesson; isAgreed?: boolean }
  | { kind: "copy"; about: Required<About> }
  /** What the catalog has for this timetable: it stays while the profile is locked. */
  | { kind: "update"; about: About & { timetable: string } }
);
type AboutLesson = About & { timetable: string; isChange: true };
export type PopupKind = Popup["kind"];
export type PopupOf<Kind extends PopupKind> = Extract<Popup, { kind: Kind }>;

export function createOpen(options: { profiles: Accessor<Profile[]> }) {
  const panels = createPanels<PanelName>({
    open: currentStep() === "wide" ? ["notes"] : [],
  });
  const settings = createArea<SettingsSection>();

  const [popup, setPopup] = createSignal<Popup | undefined>((shown) => {
    // Read in any case: what is opened later has to follow them, too.
    const profiles = options.profiles();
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
