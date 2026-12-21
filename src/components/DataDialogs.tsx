import { useRef, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import type { Backup, OwnDegreeFile } from "@/lib/primitives/storage";
import { downloadBackup } from "@/lib/backup";
import { resetAndReload, type DataPart } from "@/lib/reset";
import { DataPartsList } from "@/components/DataParts";
import { appRoot } from "@/lib/catalog";
import { degreeNames, type DegreeName } from "@/lib/degrees";
import { toast } from "@/lib/ohmtools/toast";

// The dialogs behind the settings (`useDataControls`), each a `Popup`: a
// dialog, a drawer on phones.

// The own degree files in upload order, each removable on its own; the dialog closes once none is left. Removing is
// at once, no confirmation: the user still has the file.
export function OwnDegreesDialog({
  open,
  onOpenChange,
  files,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: OwnDegreeFile[];
  onRemove: (names: string[]) => void;
}) {
  const shown = useWhileOpen(open, files);
  const remove = (names: string[]) => {
    // The buttons still take presses while the dialog fades out.
    if (open) onRemove(names);
  };
  return (
    // Removing is at once: leaving loses nothing, it closes like "Close".
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      title={m.degrees_manage_title()}
      description={m.degrees_manage_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button
            variant="secondary"
            className="compact:mr-auto"
            onClick={() => remove(files.map((file) => file.name))}
          >
            {m.degrees_remove_all()}
          </Button>
          <Button onClick={() => onOpenChange(false)}>{m.close()}</Button>
        </>
      }
    >
      <ul className="relative flex max-h-72 flex-col divide-y overflow-y-auto">
        {shown.map((file) => (
          <li key={file.name} className="flex items-center gap-2 py-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm">{file.name}</span>
              <span className="text-xs text-muted-foreground">
                {m.degree_subject_count({ count: file.data.subjects.length })}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              title={m.degrees_remove_file({ file: file.name })}
              aria-label={m.degrees_remove_file({ file: file.name })}
              onClick={() => remove([file.name])}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </Popup>
  );
}

// Picked degree files, each given its name (the `degreeProgram` subjects
// name, `.degree` never shown), filled in with its file name. Open while there
// are files; cancelling loads none of them.
export function DegreeNamesDialog({
  files: picked,
  held: loaded,
  catalog,
  onClose,
  onAdd,
}: {
  files: OwnDegreeFile[];
  // The own files already loaded: a name among them is replaced.
  held: OwnDegreeFile[];
  // The catalog's degree files, by name: one of them is replaced too.
  catalog: readonly string[];
  onClose: () => void;
  onAdd: (files: OwnDegreeFile[]) => void;
}) {
  const open = picked.length > 0;
  const files = useWhileOpen(open, picked);
  // With the files: they are among the loaded ones once the dialog closes.
  const held = useWhileOpen(open, loaded);
  const field = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState(() => files.map((file) => file.name));
  // Every new pick starts from the file names.
  const [shown, setShown] = useState(files);
  if (shown !== files) {
    setShown(files);
    setNames(files.map((file) => file.name));
  }

  // NFC like every typed name (macOS and iOS hand out file names with a
  // decomposed "ä", which would miss the `degreeProgram` spelled composed),
  // unique in any case, a catalog file's own spelling when it replaces one.
  const checked = degreeNames(
    files.map((_, i) => names[i] ?? ""),
    held,
    catalog,
  );
  const invalid = checked.some((one) => !one.name || one.problem !== null);
  const add = () => {
    if (invalid || !open) return;
    onAdd(files.map((file, i) => ({ ...file, name: checked[i].name })));
    onClose();
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      onCancel={onClose}
      initialFocus={field}
      title={m.degree_names_title()}
      description={m.degree_names_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel()}
          </Button>
          <Button disabled={invalid} onClick={add}>
            {m.degree_names_confirm()}
          </Button>
        </>
      }
    >
      <div className="relative -m-1 flex max-h-80 flex-col gap-4 overflow-y-auto p-1">
        {files.map((file, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Label htmlFor={`degree-name-${i}`}>{m.degree_name_label({ file: file.name })}</Label>
            <Input
              ref={i === 0 ? field : undefined}
              id={`degree-name-${i}`}
              value={names[i] ?? ""}
              placeholder={m.degree_name_placeholder()}
              aria-invalid={checked[i].problem !== null || undefined}
              aria-describedby={`degree-name-${i}-note`}
              onChange={(event) => setNames(names.with(i, event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Enter") add();
              }}
            />
            <DegreeNameNote id={`degree-name-${i}-note`} checked={checked[i]} />
          </div>
        ))}
      </div>
    </Popup>
  );
}

// Under a degree name: what is wrong with it, else what it replaces.
function DegreeNameNote({ id, checked }: { id: string; checked: DegreeName }) {
  if (checked.problem) {
    return (
      <p id={id} className="text-sm text-destructive">
        {checked.problem}
      </p>
    );
  }
  if (!checked.replaces) return null;
  return (
    <p id={id} className="text-sm text-muted-foreground">
      {checked.replaces === "own"
        ? m.degree_name_replaces()
        : m.degree_name_replaces_catalog({ name: checked.name })}
    </p>
  );
}

// The reset for when storage breaks the app: the chosen parts are removed,
// then the page starts again, because every hook read its state on the first
// render (like a restore). Nothing is chosen at first; "Save backup first" is
// the way back.
export function DeleteDataDialog({
  open,
  onOpenChange,
  current,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // What the app holds right now, for the backup file.
  current: Backup;
}) {
  const [chosen, setChosen] = useState<DataPart[]>([]);
  // Every opening starts with nothing chosen.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setChosen([]);
  }

  return (
    // A dialog, not a question: its action waits until a part is chosen.
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      title={m.data_delete_title()}
      description={m.data_delete_text()}
      closeLabel={m.panel_close()}
      // The parts outgrow a short screen: the list scrolls and the buttons
      // stay, until it is down to its own minimum (12rem, `DataPartsList`);
      // from there on the dialog scrolls.
      className="compact:grid-rows-[auto_minmax(12rem,1fr)]"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.cancel()}
          </Button>
          <Button
            variant="destructive"
            disabled={chosen.length === 0}
            onClick={async () => {
              if (!(await resetAndReload(chosen))) toast.error(m.data_delete_error());
            }}
          >
            {m.data_delete_confirm()}
          </Button>
        </>
      }
    >
      <DataPartsList id="delete" chosen={chosen} onChange={setChosen} />
      <Button
        variant="secondary"
        className="compact:justify-self-start"
        onClick={() => downloadBackup(current)}
      >
        <Download data-icon="inline-start" />
        {m.backup_save_first()}
      </Button>
    </Popup>
  );
}

// An absolute http(s) URL, the only kind storage keeps, written out in full:
// the browser reads "https:/host/c" as "https://host/c", storage refuses
// anything without "//" (and the next start would read the built-in one).
function catalogUrlOf(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

// Where the catalog is read from. Empty or "Use default" = the built-in one.
export function CatalogUrlDialog({
  open,
  onOpenChange,
  url,
  defaultUrl,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string | null;
  defaultUrl: string;
  // `false` when the browser refused to store it (said by a toast of its own).
  onSave: (url: string | null) => boolean;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(url ?? "");
  // Every opening starts from the URL in use.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setValue(url ?? "");
  }

  const trimmed = value.trim();
  const typed = trimmed === "" ? null : catalogUrlOf(trimmed);
  const invalid = trimmed !== "" && typed === null;

  const save = (next: string | null) => {
    if (next !== url && onSave(next)) toast.success(m.toast_catalog_url_saved());
    onOpenChange(false);
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      initialFocus={field}
      title={m.catalog_url_title()}
      description={m.catalog_url_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button
            variant="secondary"
            className="compact:mr-auto"
            disabled={url === null}
            onClick={() => save(null)}
          >
            {m.catalog_url_default()}
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.cancel()}
          </Button>
          <Button disabled={invalid} onClick={() => save(typed)}>
            {m.catalog_url_save()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="catalog-url">{m.catalog_url_label()}</Label>
        <Input
          ref={field}
          id="catalog-url"
          type="url"
          value={value}
          placeholder={new URL(defaultUrl, appRoot()).href}
          aria-invalid={invalid || undefined}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !invalid) save(typed);
          }}
        />
        {invalid && <p className="text-sm text-destructive">{m.catalog_url_invalid()}</p>}
      </div>
    </Popup>
  );
}
