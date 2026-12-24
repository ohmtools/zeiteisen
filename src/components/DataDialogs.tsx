import { useRef, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brokenField, problemId } from "@/components/brokenField";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import type { Backup, OwnDegreeFile } from "@/lib/primitives/storage";
import { downloadBackup } from "@/lib/backup";
import { resetAndReload, type DataPart } from "@/lib/reset";
import { catalogUrlOf } from "@/components/catalogUrl";
import { DataPartsList } from "@/components/DataParts";
import { useInitialFocus } from "@/hooks/useInitialFocus";
import { appRoot } from "@/lib/catalog";
import { degreeNames, type DegreeName } from "@/lib/degrees";
import { toast } from "@/lib/ohmtools/toast";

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
    if (open) onRemove(names);
  };
  return (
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

export function DegreeNamesDialog({
  files: picked,
  held: loaded,
  catalog,
  onClose,
  onAdd,
}: {
  files: OwnDegreeFile[];
  held: OwnDegreeFile[];
  catalog: readonly string[];
  onClose: () => void;
  onAdd: (files: OwnDegreeFile[]) => void;
}) {
  const open = picked.length > 0;
  const files = useWhileOpen(open, picked);
  const held = useWhileOpen(open, loaded);
  const field = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(open, field);
  const [names, setNames] = useState(() => files.map((file) => file.name));
  const [shown, setShown] = useState(files);
  if (shown !== files) {
    setShown(files);
    setNames(files.map((file) => file.name));
  }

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
      initialFocus={initialFocus}
      title={m.degree_names_title()}
      description={m.degree_names_text()}
      closeLabel={m.panel_close()}
      className="wrap-anywhere"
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
      {/* 4px of room: the region would cut off a field's focus ring. */}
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

function DegreeNameNote({ id, checked }: { id: string; checked: DegreeName }) {
  if (checked.problem) {
    return <FieldError id={id}>{checked.problem}</FieldError>;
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

export function DeleteDataDialog({
  open,
  onOpenChange,
  current,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: Backup;
}) {
  const [chosen, setChosen] = useState<DataPart[]>([]);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setChosen([]);
  }

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      title={m.data_delete_title()}
      description={m.data_delete_text()}
      closeLabel={m.panel_close()}
      // Else the list shrinks to nothing on a landscape phone.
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
  onSave: (url: string | null) => boolean;
}) {
  const field = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(open, field);
  const [value, setValue] = useState(url ?? "");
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
      initialFocus={initialFocus}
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
          {...brokenField("catalog-url", invalid)}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !invalid) save(typed);
          }}
        />
        {invalid && (
          <FieldError id={problemId("catalog-url")}>{m.catalog_url_invalid()}</FieldError>
        )}
      </div>
    </Popup>
  );
}
