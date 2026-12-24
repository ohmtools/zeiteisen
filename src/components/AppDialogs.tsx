import { useEffect, useState } from "react";
import { m } from "@/i18n";
import { ImportDialog } from "@/components/ImportDialog";
import { SubjectCopyDialog } from "@/components/SubjectCopyDialog";
import { SubjectEditor, type EditRequest } from "@/components/SubjectEditor";
import { TimetablePickerDialog } from "@/components/TimetablePickerDialog";
import { UpdateDialog } from "@/components/UpdateDialog";
import type { useProfiles } from "@/hooks/useProfiles";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import type { Catalog } from "@/lib/primitives/catalog";
import { timetableByName, type ProfileName } from "@/lib/primitives/profile";
import type { Subject } from "@/lib/primitives/subject";
import type { SharedTimetable, TimetableName } from "@/lib/primitives/timetable";
import { toast } from "@/lib/ohmtools/toast";

export function AppDialogs({
  profiles,
  catalog,
  catalogOffline,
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
  catalog: Catalog;
  catalogOffline: boolean;
  catalogSearching: boolean;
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
  copying: Subject | null;
  onCopyingChange: (copying: Subject | null) => void;
  onAddEmpty: () => TimetableName | null;
  onRefreshCatalog: () => void;
}) {
  const mode = useWhileOpen(picking !== null, picking) ?? "add";
  const [addingTo, setAddingTo] = useState<ProfileName | null>(null);
  if ((picking === "add") !== (addingTo !== null)) {
    setAddingTo(picking === "add" ? profiles.activeName : null);
  }
  // Another tab renamed, removed or locked the profile the timetables are for.
  const targetGone = addingTo !== null && (addingTo !== profiles.activeName || profiles.locked);
  useEffect(() => {
    if (targetGone) onPickingChange(null);
  }, [targetGone, onPickingChange]);
  const toUpdate = updating === null ? null : (timetableByName(profiles.active, updating) ?? null);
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
        open={picking !== null && !targetGone}
        mode={mode}
        onOpenChange={(open) => {
          if (!open) onPickingChange(null);
        }}
        profiles={profiles.profiles}
        catalog={catalog}
        offline={catalogOffline}
        searching={catalogSearching}
        unreachable={catalogUnreachable}
        target={mode === "add" ? profiles.active : undefined}
        onRetry={onRefreshCatalog}
        onConfirm={(name, sources) => {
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

      <ImportDialog
        open={importing}
        onOpenChange={(open) => {
          onImportingChange(open);
          if (!open) onLinkPayloadChange(null);
        }}
        profiles={profiles.profiles}
        catalog={catalog}
        offline={catalogOffline}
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
