import { useState, type ReactNode } from "react";
import { Check, Copy, Lock, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { ExportButtons } from "@/components/ExportButtons";
import { ProfileNameDialog } from "@/components/ProfileNameDialog";
import { PROFILE_TRIGGER, ProfileTriggerContent } from "@/components/ProfileTrigger";
import type { Catalog } from "@/lib/primitives/catalog";
import type { SemesterDates } from "@/lib/primitives/meta";
import { duplicateName, nameTaken, profileByName, type Profile } from "@/lib/primitives/profile";

type Props = {
  profiles: Profile[];
  activeName: string;
  dates: SemesterDates | null;
  catalog: Catalog;
  ownCatalog: boolean;
  onSelect: (name: string) => void;
  onOpenAdd: () => void;
  onRename: (from: string, to: string) => void;
  onDuplicate: (source: string, name: string) => void;
  onRemove: (name: string) => void;
  onOpenImport: () => void;
};

export function ProfileMenu({
  profiles,
  activeName,
  dates,
  catalog,
  ownCatalog,
  onSelect,
  onOpenAdd,
  onRename,
  onDuplicate,
  onRemove,
  onOpenImport,
}: Props) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const active = profileByName(profiles, activeName);
  const source = duplicating === null ? undefined : profileByName(profiles, duplicating);
  if (renaming !== null && !profiles.some((one) => one.name === renaming && !one.locked)) {
    setRenaming(null);
  }
  if (duplicating !== null && !source) setDuplicating(null);
  const then = (run: () => void) => () => {
    setOpen(false);
    run();
  };

  const body = (
    <div className="flex flex-col gap-3 text-sm">
      <h2 className="text-base font-semibold">{m.groups_profile()}</h2>
      <div className="-mx-2 flex flex-col">
        {profiles.map((profile) => (
          <div key={profile.name} className="flex items-center">
            <Button
              variant="ghost"
              className="h-9 min-w-0 flex-1 justify-start gap-2 px-2 font-normal"
              aria-current={profile.name === activeName || undefined}
              onClick={then(() => onSelect(profile.name))}
            >
              {profile.name === activeName ? (
                <Check data-icon="inline-start" />
              ) : (
                <span className="size-4 shrink-0" />
              )}
              <span className="truncate">{profile.name}</span>
              {profile.locked && (
                <Lock className="text-muted-foreground" aria-label={m.profile_locked()} />
              )}
            </Button>
            <RowAction
              label={m.profile_rename_named({ name: profile.name })}
              disabled={profile.locked}
              onClick={then(() => setRenaming(profile.name))}
            >
              <Pencil />
            </RowAction>
            <RowAction
              label={m.profile_duplicate_named({ name: profile.name })}
              onClick={then(() => setDuplicating(profile.name))}
            >
              <Copy />
            </RowAction>
            <RowAction
              label={m.profile_delete_named({ name: profile.name })}
              disabled={profile.locked}
              onClick={then(() => onRemove(profile.name))}
            >
              <Trash2 />
            </RowAction>
          </div>
        ))}
      </div>
      <div className="-mx-2 flex flex-col border-t pt-3">
        <Button variant="ghost" className="justify-start px-2" onClick={then(onOpenAdd)}>
          <Plus data-icon="inline-start" />
          {m.profile_add()}
        </Button>
        <Button variant="ghost" className="justify-start px-2" onClick={then(onOpenImport)}>
          <Upload data-icon="inline-start" />
          {m.profile_import()}
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-t pt-3">
        <span className="text-xs wrap-anywhere text-muted-foreground">
          {m.profile_export({ name: activeName })}
        </span>
        <ExportButtons dates={dates} profile={active} catalog={catalog} ownCatalog={ownCatalog} />
      </div>
    </div>
  );

  return (
    <>
      <Popup
        kind="popover"
        trigger={
          <Button
            variant="ghost"
            className={PROFILE_TRIGGER}
            aria-label={m.profile_menu({ name: activeName })}
          >
            <ProfileTriggerContent name={activeName} />
          </Button>
        }
        open={open}
        onOpenChange={setOpen}
        title={m.groups_profile()}
        titleHidden
        align="start"
        className="gap-3 compact:w-80"
      >
        {body}
      </Popup>

      <ProfileNameDialog
        open={renaming !== null}
        mode="rename"
        initial={renaming ?? ""}
        taken={(name) => nameTaken(profiles, name, renaming ?? undefined)}
        onOpenChange={(next) => {
          if (!next) setRenaming(null);
        }}
        onSubmit={(name) => {
          if (renaming !== null) onRename(renaming, name);
        }}
      />

      <ProfileNameDialog
        open={duplicating !== null}
        mode="duplicate"
        initial={source ? duplicateName(profiles, source) : ""}
        taken={(name) => nameTaken(profiles, name)}
        onOpenChange={(next) => {
          if (!next) setDuplicating(null);
        }}
        onSubmit={(name) => {
          if (duplicating !== null) onDuplicate(duplicating, name);
        }}
      />
    </>
  );
}

function RowAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground hover:text-foreground"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
