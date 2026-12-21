import { useEffect } from "react";
import { m } from "@/i18n";
import { ImportDialog } from "@/components/ImportDialog";
import { SubjectCopyDialog } from "@/components/SubjectCopyDialog";
import { SubjectEditor, type EditRequest } from "@/components/SubjectEditor";
import { TimetablePickerDialog } from "@/components/TimetablePickerDialog";
import { UpdateDialog } from "@/components/UpdateDialog";
import type { useProfiles } from "@/hooks/useProfiles";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import type { Catalog } from "@/lib/primitives/catalog";
import { timetableByName } from "@/lib/primitives/profile";
import type { Subject } from "@/lib/primitives/subject";
import type { SharedTimetable, TimetableName } from "@/lib/primitives/timetable";
import { toast } from "@/lib/ohmtools/toast";

// App's dialogs, lazy with the panels (`components/deferred`). Which one is
// open stays in App: a share link opened directly sets `importing` on the
// first render, and the dialog shows once this chunk has arrived. The subject
// editor sits here because both the tree and a block's details open it.
export function AppDialogs({
  profiles,
  catalog,
  online,
  catalogSearching,
  catalogUnreachable,
  picking,
  onPickingChange,
  updating,
  onUpdatingChange,
  importing,
  onImportingChange,
  linkPayload,
  onLinkPayloadChange,
  editing,
  onEditingChange,
  copying,
  onCopyingChange,
  onAddEmpty,
  onRefreshCatalog,
}: {
  profiles: ReturnType<typeof useProfiles>;
  // Already `Catalog.empty` while offline.
  catalog: Catalog;
  online: boolean;
  // Still being read for the first time: what it does not list may come.
  catalogSearching: boolean;
  // Offline, or the user's own catalog does not answer.
  catalogUnreachable: boolean;
  picking: "new-profile" | "add" | null;
  onPickingChange: (picking: "new-profile" | "add" | null) => void;
  updating: TimetableName | null;
  onUpdatingChange: (updating: TimetableName | null) => void;
  importing: boolean;
  onImportingChange: (importing: boolean) => void;
  linkPayload: SharedTimetable[] | null;
  onLinkPayloadChange: (payload: SharedTimetable[] | null) => void;
  editing: EditRequest | null;
  onEditingChange: (editing: EditRequest | null) => void;
  // The class to copy into another timetable, or `null`.
  copying: Subject | null;
  onCopyingChange: (copying: Subject | null) => void;
  onAddEmpty: () => TimetableName | null;
  onRefreshCatalog: () => void;
}) {
  const mode = useWhileOpen(picking !== null, picking) ?? "add";
  const toUpdate = updating === null ? null : (timetableByName(profiles.active, updating) ?? null);
  // Removed or renamed in another tab: closed for good, or it would come back
  // by itself with the timetable.
  const updateGone = updating !== null && toUpdate === null;
  useEffect(() => {
    if (updateGone) onUpdatingChange(null);
  }, [updateGone, onUpdatingChange]);
  return (
    <>
      <SubjectEditor
        request={editing}
        timetables={profiles.timetables}
        library={profiles.profiles.flatMap((profile) => profile.timetables)}
        profileName={profiles.activeName}
        locked={profiles.locked}
        onClose={() => onEditingChange(null)}
        onSave={profiles.editSubjects}
        onDelete={profiles.removeSubject}
        onAddEmpty={onAddEmpty}
      />

      <SubjectCopyDialog
        subject={copying}
        timetables={profiles.timetables}
        profileName={profiles.activeName}
        locked={profiles.locked}
        onClose={() => onCopyingChange(null)}
        onSave={profiles.editSubjects}
        onEdit={onEditingChange}
        onAddEmpty={onAddEmpty}
      />

      <TimetablePickerDialog
        open={picking !== null}
        mode={mode}
        onOpenChange={(open) => {
          if (!open) onPickingChange(null);
        }}
        profiles={profiles.profiles}
        catalog={catalog}
        offline={!online}
        searching={catalogSearching}
        unreachable={catalogUnreachable}
        target={mode === "add" ? profiles.active : undefined}
        onRetry={onRefreshCatalog}
        onConfirm={(name, sources) => {
          // A profile and its timetables are created in one state change.
          const added =
            picking === "new-profile"
              ? profiles.addProfile(name, sources)
              : profiles.addTimetables(sources);
          if (added && sources.length > 0) {
            toast.success(m.picker_added({ count: sources.length }));
          }
          return added;
        }}
      />

      <UpdateDialog
        timetable={toUpdate}
        catalog={catalog}
        locked={profiles.locked}
        onOpenChange={(open) => {
          if (!open) onUpdatingChange(null);
        }}
        onReplace={profiles.replaceTimetable}
      />

      {/* Outside the panels: a fresh device opening a share link has nothing
          in the tree yet, while this still has to show. */}
      <ImportDialog
        open={importing}
        onOpenChange={(open) => {
          onImportingChange(open);
          if (!open) onLinkPayloadChange(null);
        }}
        profiles={profiles.profiles}
        catalog={catalog}
        offline={!online}
        searching={catalogSearching}
        initial={linkPayload}
        onImport={(profile, unresolved) => {
          if (!profiles.addProfileObject(profile)) return false;
          onLinkPayloadChange(null);
          toast.success(m.toast_imported({ name: profile.name }));
          if (unresolved > 0) toast.warning(m.import_unresolved({ count: unresolved }));
          return true;
        }}
      />
    </>
  );
}
