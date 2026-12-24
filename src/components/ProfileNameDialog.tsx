import { useRef, useState } from "react";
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
import { normalizeName } from "@/lib/primitives/name";

type Props = {
  open: boolean;
  mode: "rename" | "duplicate";
  initial: string;
  taken: (name: string) => boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => void;
};

export function ProfileNameDialog({ open, mode, initial, taken, onOpenChange, onSubmit }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(open, field);
  const [name, setName] = useState(initial);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setName(initial);
  }

  const wanted = normalizeName(name);
  const clash = useWhileOpen(open, taken(wanted));
  const problem = clash ? m.profile_name_taken() : nameProblemText(wanted);
  const invalid = !wanted || problem !== null;

  const submit = () => {
    if (invalid) return;
    onSubmit(wanted);
    onOpenChange(false);
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      initialFocus={initialFocus}
      title={mode === "rename" ? m.profile_rename() : m.profile_duplicate_title()}
      description={mode === "rename" ? m.profile_rename_text() : m.profile_duplicate_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.cancel()}
          </Button>
          <Button disabled={invalid} onClick={submit}>
            {mode === "rename" ? m.profile_save() : m.profile_duplicate_confirm()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="profile-name">{m.profile_name()}</Label>
        <Input
          ref={field}
          id="profile-name"
          value={name}
          {...brokenField("profile-name", problem !== null)}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
        <FieldError id={problemId("profile-name")}>{problem}</FieldError>
      </div>
    </Popup>
  );
}
