import { useEffect, useState } from "react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { SubjectDialog, type SubjectTarget } from "@/components/SubjectDialog";
import { sameSubject, type Subject, type Subjects } from "@/lib/primitives/subject";
import type { Timetable, TimetableName, TimetableSubjectExtra } from "@/lib/primitives/timetable";

// `index` null adds one. `subject`: what must still sit at that index, else
// nothing opens.
export type EditRequest = { name: TimetableName; index: number | null; subject?: Subject };

export function SubjectEditor({
  request,
  timetables,
  library,
  profileName,
  locked,
  onClose,
  onSave,
  onDelete,
  onAddEmpty,
}: {
  request: EditRequest | null;
  timetables: readonly Timetable[];
  library: readonly Timetable[];
  profileName: string;
  locked: boolean;
  onClose: () => void;
  onSave: (name: TimetableName, subjects: Subjects<TimetableSubjectExtra>) => void;
  onDelete: (name: TimetableName, index: number) => void;
  onAddEmpty: () => TimetableName | null;
}) {
  // Another tab may shift the indexes: the editor closes when another subject
  // sits at this one.
  const [taken, setTaken] = useState<{
    request: EditRequest;
    subject: Subject | null;
    asking: boolean;
  } | null>(null);
  const [seen, setSeen] = useState(request);
  if (request !== seen) {
    setSeen(request);
    const timetable = request && timetables.find((one) => one.name === request.name);
    setTaken(
      request && timetable
        ? {
            request,
            subject:
              request.index === null
                ? null
                : (request.subject ?? timetable.subjects.getSubject(request.index)),
            // An edit ends the catalog's updates: asked before the editor opens,
            // never after the changes are made (user decision).
            asking: timetable.origin.kind === "catalog",
          }
        : null,
    );
  }
  const timetable = taken && timetables.find((one) => one.name === taken.request.name);
  const index = taken?.request.index ?? null;
  const stillThere =
    taken !== null &&
    timetable !== undefined &&
    timetable !== null &&
    (index === null ||
      (taken.subject !== null &&
        index < timetable.subjects.length &&
        sameSubject(timetable.subjects.getSubject(index), taken.subject)));
  if (request === seen && taken !== null && (locked || !stillThere)) setTaken(null);
  const dropped = request !== null && request === seen && taken === null;
  useEffect(() => {
    if (dropped) onClose();
  }, [dropped, onClose]);
  const target: SubjectTarget | null =
    taken && !taken.asking && stillThere && !locked ? { timetable: timetable!, index } : null;
  const [asked, setAsked] = useState<TimetableName>("");
  if (taken?.asking && taken.request.name !== asked) setAsked(taken.request.name);
  const asking = taken !== null && taken.asking && stillThere && !locked;
  const adding = index === null;

  return (
    <>
      <SubjectDialog
        target={target}
        library={library}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onSave={(subjects) => {
          if (taken) onSave(taken.request.name, subjects);
        }}
        onDelete={(index) => {
          if (taken) onDelete(taken.request.name, index);
        }}
      />

      <Popup
        kind="question"
        open={asking && !adding}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={
          <span className="wrap-anywhere">
            {m.subject_catalog_edit_title({ timetable: asked })}
          </span>
        }
        description={
          <span className="wrap-anywhere">
            {m.subject_catalog_edit_text({ timetable: asked, profile: profileName })}
          </span>
        }
        action={m.subject_catalog_edit_confirm()}
        onAction={() => setTaken(taken && { ...taken, asking: false })}
        cancel={m.cancel()}
      />

      <Popup
        kind="dialog"
        // Suggests a new timetable instead (user decision).
        open={asking && adding}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onCancel={onClose}
        title={m.subject_catalog_add_title({ timetable: asked })}
        description={m.subject_catalog_add_text({ timetable: asked })}
        closeLabel={m.panel_close()}
        className="wrap-anywhere"
      >
        <div className="flex flex-col gap-2 *:data-[slot=button]:min-h-11 compact:*:data-[slot=button]:min-h-9">
          <Button
            onClick={() => {
              if (!asking) return;
              const fresh = onAddEmpty();
              if (fresh)
                setTaken({
                  request: { name: fresh, index: null },
                  subject: null,
                  asking: false,
                });
            }}
          >
            {m.subject_catalog_add_empty()}
          </Button>
          <Button
            variant="secondary"
            className="h-auto py-1.5 whitespace-normal"
            onClick={() => setTaken(taken && { ...taken, asking: false })}
          >
            {m.subject_catalog_add_confirm({ timetable: asked })}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel()}
          </Button>
        </div>
      </Popup>
    </>
  );
}
