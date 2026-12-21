import { useState } from "react";
import { FilePlus } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import type { EditRequest } from "@/components/SubjectEditor";
import { toast } from "@/lib/ohmtools/toast";
import { mentionLabel } from "@/lib/mentions";
import { compareNames } from "@/lib/primitives/name";
import { Subjects, type Subject } from "@/lib/primitives/subject";
import type { Timetable, TimetableName, TimetableSubjectExtra } from "@/lib/primitives/timetable";

export function SubjectCopyDialog({
  subject,
  timetables,
  profileName,
  locked,
  onClose,
  onSave,
  onEdit,
  onAddEmpty,
}: {
  subject: Subject | null;
  timetables: readonly Timetable[];
  profileName: string;
  locked: boolean;
  onClose: () => void;
  onSave: (name: TimetableName, subjects: Subjects<TimetableSubjectExtra>) => void;
  onEdit: (request: EditRequest) => void;
  onAddEmpty: () => TimetableName | null;
}) {
  const [shown, setShown] = useState(subject);
  if (subject !== null && subject !== shown) setShown(subject);
  const [asked, setAsked] = useState<TimetableName>("");
  const [asking, setAsking] = useState(false);
  if (!shown) return null;

  const open = subject !== null && !locked;
  const close = () => {
    setAsking(false);
    onClose();
  };
  const copyInto = (name: TimetableName, subjects: Subjects<TimetableSubjectExtra>) => {
    onSave(name, subjects.withAdded(shown, { enabled: true }));
    const request = { name, index: subjects.length, subject: shown };
    toast.success(m.toast_subject_copied({ timetable: name }), {
      duration: 8000,
      action: { label: m.subject_catalog_edit_confirm(), onClick: () => onEdit(request) },
    });
    close();
  };
  const target = timetables.find((one) => one.name === asked);

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      onCancel={close}
      title={m.details_copy()}
      description={m.subject_copy_text({ subject: mentionLabel(shown) })}
      closeLabel={m.panel_close()}
      footer={
        <Button variant="ghost" onClick={close}>
          {m.cancel()}
        </Button>
      }
    >
      <div className="relative -mx-2.5 flex max-h-[20rem] flex-col overflow-y-auto">
        {[...timetables]
          .sort((a, b) => compareNames(a.name, b.name))
          .map((timetable) => {
            const fromCatalog = timetable.origin.kind === "catalog";
            return (
              <Button
                key={timetable.name}
                variant="ghost"
                className="h-auto min-h-11 shrink-0 justify-start px-2.5 py-1.5 text-left"
                onClick={() => {
                  if (fromCatalog) {
                    setAsked(timetable.name);
                    setAsking(true);
                  } else copyInto(timetable.name, timetable.subjects);
                }}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{timetable.name}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {fromCatalog ? m.subject_copy_catalog() : m.subject_copy_own()}
                  </span>
                </span>
              </Button>
            );
          })}
        <Button
          variant="ghost"
          className="h-11 shrink-0 justify-start px-2.5"
          onClick={() => {
            const fresh = onAddEmpty();
            if (fresh) copyInto(fresh, Subjects.empty());
          }}
        >
          <FilePlus data-icon="inline-start" />
          {m.subject_copy_new()}
        </Button>
      </div>

      <Popup
        kind="question"
        open={open && asking && target !== undefined}
        onOpenChange={setAsking}
        title={m.subject_catalog_copy_title({ timetable: asked })}
        description={m.subject_catalog_edit_text({ timetable: asked, profile: profileName })}
        action={m.subject_catalog_copy_confirm()}
        onAction={() => {
          if (target) copyInto(asked, target.subjects);
        }}
        cancel={m.cancel()}
      />
    </Popup>
  );
}
