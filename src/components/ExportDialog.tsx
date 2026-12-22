import { useState } from "react";
import { addMonths, parseISO } from "date-fns";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { DateRange } from "@/lib/primitives/occurrence";
import { isoDay } from "@/lib/primitives/week";
import { isClassDate } from "@/lib/subjects";

type PickerProps = {
  id: string;
  label: string;
  value: string;
  onChange: (date: string) => void;
};

function DatePicker({ id, label, value, onChange }: PickerProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="date"
        className="font-mono"
        // As typed: written back in another form, a half-typed date is emptied.
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (range: DateRange) => void;
};

export function ExportDialog({ open, onOpenChange, onExport }: Props) {
  const [start, setStart] = useState(() => isoDay(new Date()));
  const [end, setEnd] = useState(() => isoDay(addMonths(new Date(), 4)));
  const complete = isClassDate(start) && isClassDate(end);
  const invalid = complete && end < start;

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      title={m.export_title()}
      description={m.export_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.cancel()}
          </Button>
          <Button
            disabled={!complete || invalid}
            onClick={() => {
              if (!open) return;
              onExport({ start: parseISO(start), end: parseISO(end) });
              onOpenChange(false);
            }}
          >
            {m.export_confirm()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <DatePicker id="export-start" label={m.export_start()} value={start} onChange={setStart} />
        <DatePicker id="export-end" label={m.export_end()} value={end} onChange={setEnd} />
        {invalid && <p className="text-sm text-destructive">{m.export_invalid()}</p>}
      </div>
    </Popup>
  );
}
