import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brokenField, problemId } from "@/components/brokenField";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import { useInitialFocus } from "@/hooks/useInitialFocus";
import { nameProblemText } from "@/lib/names";
import { normalizeName, sameName } from "@/lib/primitives/name";
import type { TimetableName } from "@/lib/primitives/timetable";

export function TimetableDialog({
  name,
  taken,
  locked,
  onClose,
  onRename,
  onRemove,
}: {
  name: TimetableName | null;
  taken: (name: string) => boolean;
  locked: boolean;
  onClose: () => void;
  onRename: (to: string) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(name ?? "");
  const [shown, setShown] = useState(name);
  if (shown !== name) {
    setShown(name);
    if (name !== null) setDraft(name);
  }
  const field = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(name !== null && !locked, field);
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
      initialFocus={initialFocus}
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
          {...brokenField("timetable-name", problem !== null)}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
          }}
        />
        <FieldError id={problemId("timetable-name")}>{problem}</FieldError>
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
