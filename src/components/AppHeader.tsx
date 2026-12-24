import type { ReactNode } from "react";
import { Layers, Lock, LockOpen, Settings, StickyNote } from "lucide-react";
import { m } from "@/i18n";
import { Button } from "@/components/ui/button";
import { AppLogo } from "@/components/ProfileTrigger";
import type { Step } from "@/lib/ohmtools/steps";

export type Panel = "groups" | "notes";

// Filled while open, hovered too: dark mode's ghost hover is darker than the fill.
const ICON =
  "aria-pressed:bg-accent aria-pressed:hover:bg-accent dark:aria-pressed:hover:bg-accent";

export function HeaderActions({
  step,
  locked,
  onToggleLock,
  panel,
  onPanel,
  settings,
  onSettings,
  welcome = false,
}: {
  step: Step;
  locked: boolean;
  onToggleLock: () => void;
  panel: Panel | null;
  onPanel: (panel: Panel | null) => void;
  settings: boolean;
  onSettings: () => void;
  welcome?: boolean;
}) {
  const toggle = (next: Panel) => onPanel(panel === next ? null : next);
  return (
    <>
      {!welcome && step === "narrow" && <LockButton locked={locked} onToggle={onToggleLock} />}
      {!welcome && (
        <>
          {step === "wide" ? (
            <Button
              variant="ghost"
              className={ICON}
              aria-pressed={panel === "groups"}
              onClick={() => toggle("groups")}
            >
              <Layers data-icon="inline-start" />
              {m.panel_groups()}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className={ICON}
              aria-label={m.panel_groups()}
              aria-pressed={panel === "groups"}
              onClick={() => toggle("groups")}
            >
              <Layers />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className={ICON}
            aria-label={m.notes_title()}
            aria-keyshortcuts={step === "narrow" ? undefined : "n"}
            aria-pressed={panel === "notes"}
            onClick={() => toggle("notes")}
          >
            <StickyNote />
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon"
        className={ICON}
        aria-label={m.tab_settings()}
        aria-pressed={settings}
        onClick={onSettings}
      >
        <Settings />
      </Button>
    </>
  );
}

// The logo and the name (user decision, 2026-12-16). On phones, upright or
// sideways, the name does not fit.
export function HeaderBrand({
  step,
  profile,
  locked,
  onToggleLock,
  welcome = false,
}: {
  step: Step;
  profile: ReactNode;
  locked: boolean;
  onToggleLock: () => void;
  welcome?: boolean;
}) {
  const name = (
    <span className="font-heading text-base font-semibold whitespace-nowrap">{m.app_title()}</span>
  );
  if (welcome) {
    return (
      <>
        <AppLogo />
        {name}
      </>
    );
  }
  return (
    <>
      <AppLogo />
      {step !== "narrow" && <span className="contents short:hidden">{name}</span>}
      <div aria-hidden className="h-6 w-px shrink-0 bg-border compact:mx-2 short:mx-0" />
      {profile}
      {step !== "narrow" && <LockButton locked={locked} onToggle={onToggleLock} />}
    </>
  );
}

// On every view of the profile (header, groups), never on the notes or the
// settings. No `aria-pressed`: the name says what a press does, and "Unlock …,
// pressed" reads as the opposite.
export function LockButton({ locked, onToggle }: { locked: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={locked ? "bg-accent hover:bg-accent dark:hover:bg-accent" : undefined}
      aria-label={locked ? m.groups_unlock_hint() : m.groups_lock_hint()}
      title={locked ? m.groups_unlock_hint() : m.groups_lock_hint()}
      onClick={onToggle}
    >
      {locked ? <Lock /> : <LockOpen />}
    </Button>
  );
}
