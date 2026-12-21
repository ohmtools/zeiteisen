import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import { nameProblemText } from "@/lib/names";
import { normalizeName, sameName } from "@/lib/primitives/name";
import type { TimetableName } from "@/lib/primitives/timetable";

// A timetable's pen: its name, and "Remove timetable" (at once: the toast
// offers "Undo", which brings back the profile's copy and its pick).
export function TimetableDialog({
  name,
  taken,
  locked,
  onClose,
  onRename,
  onRemove,
}: {
  // The timetable it is about; `null` = closed.
  name: TimetableName | null;
  // Whether another timetable of the profile already goes by that name.
  taken: (name: string) => boolean;
  locked: boolean;
  onClose: () => void;
  onRename: (to: string) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(name ?? "");
  // Every opening starts from the timetable's name.
  const [shown, setShown] = useState(name);
  if (shown !== name) {
    setShown(name);
    if (name !== null) setDraft(name);
  }
  const field = useRef<HTMLInputElement>(null);
  const wanted = normalizeName(draft);
  const clash = useWhileOpen(
    name !== null,
    name !== null && !sameName(wanted, name) && taken(wanted),
  );
  const problem = !wanted
    ? m.tree_rename_empty()
    : clash
      ? m.tree_rename_taken()
      : nameProblemText(wanted);
  const save = () => {
    if (problem) return;
    if (name !== null && wanted !== name) onRename(wanted);
    onClose();
  };

  return (
    <Popup
      kind="dialog"
      open={name !== null && !locked}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onCancel={onClose}
      title={m.timetable_manage_title()}
      initialFocus={field}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel()}
          </Button>
          <Button disabled={problem !== null} onClick={save}>
            {m.profile_save()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="timetable-name">{m.profile_name()}</Label>
        <Input
          ref={field}
          id="timetable-name"
          value={draft}
          aria-invalid={problem !== null || undefined}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
          }}
        />
        {problem && <p className="text-sm text-destructive">{problem}</p>}
      </div>
      <Button
        variant="ghost"
        className="-ml-2.5 justify-start self-start px-2.5 text-destructive"
        onClick={() => {
          onRemove();
          onClose();
        }}
      >
        <Trash2 data-icon="inline-start" />
        {m.timetable_remove()}
      </Button>
    </Popup>
  );
}
