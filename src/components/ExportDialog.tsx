import { useState } from "react";
import { addMonths, parseISO } from "date-fns";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { brokenField, problemId } from "@/components/brokenField";
import type { DateRange } from "@/lib/primitives/occurrence";
import { isoDay } from "@/lib/primitives/week";
import { isClassDate } from "@/lib/subjects";

type PickerProps = {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  onChange: (date: string) => void;
};

// The device's own field: over a dialog no popover opens.
function DatePicker({ id, label, value, invalid, onChange }: PickerProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="date"
        className="font-mono"
        // As typed: written back in another form, a half-typed date is emptied.
        value={value}
        {...brokenField("export", invalid)}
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
  // While a year is typed the field reads year 2, then 20.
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
        <DatePicker
          id="export-start"
          label={m.export_start()}
          value={start}
          invalid={invalid}
          onChange={setStart}
        />
        <DatePicker
          id="export-end"
          label={m.export_end()}
          value={end}
          invalid={invalid}
          onChange={setEnd}
        />
        {invalid && <FieldError id={problemId("export")}>{m.export_invalid()}</FieldError>}
      </div>
    </Popup>
  );
}
