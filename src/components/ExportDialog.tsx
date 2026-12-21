import { useState } from "react";
import { addMonths, parseISO } from "date-fns";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { DateRange } from "@/lib/primitives/occurrence";
import { isIsoDate } from "@/lib/primitives/subject";
import { isoDay } from "@/lib/primitives/week";

type PickerProps = {
  id: string;
  label: string;
  value: string;
  onChange: (date: string) => void;
};

// The device's own date field, like the subject editor's dates: a calendar
// popover would stand over the dialog, and over a popup only a dialog or a
// question may (DESIGN.md, "Popups"). It holds what the field says, a date or
// not: written back in another form, the browser empties a half-typed one.
function DatePicker({ id, label, value, onChange }: PickerProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="date"
        className="font-mono"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

// While a year is typed the field reads "0002-…", "0020-…": real dates, but an
// export from there would expand two thousand years and freeze the page.
function isPlausible(date: string): boolean {
  return isIsoDate(date) && date >= "2000" && date < "2100";
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (range: DateRange) => void;
};

// The fallback without a global dates file: nothing says when the
// lecture period starts and ends, so the user picks the range before the same
// expansion runs with `Repeat`-only filtering.
export function ExportDialog({ open, onOpenChange, onExport }: Props) {
  const [start, setStart] = useState(() => isoDay(new Date()));
  const [end, setEnd] = useState(() => isoDay(addMonths(new Date(), 4)));
  const complete = isPlausible(start) && isPlausible(end);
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
