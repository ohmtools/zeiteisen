import { useEffect, useId, useRef, useState } from "react";
import { FilePlus, RefreshCw, Search, Sparkles, Upload, WifiOff } from "lucide-react";
import { useStep } from "@/lib/ohmtools/steps";
import { toast } from "@/lib/ohmtools/toast";
import { cn } from "cn";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SkillDialog } from "@/components/SkillDialog";
import { brokenField, problemId } from "@/lib/brokenField";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import { useInitialFocus } from "@/hooks/useInitialFocus";
import type { Catalog } from "@/lib/primitives/catalog";
import type { Profile } from "@/lib/primitives/profile";
import { Subjects } from "@/lib/primitives/subject";
import type { TimetableSource } from "@/lib/primitives/timetable";
import {
  blockedRows,
  emptyKey,
  fileOf,
  finalNames,
  libraryRows,
  loadRow,
  sectionsOf,
  statusOf,
  uploadKey,
  withPicked,
  type LibraryRow,
} from "@/lib/library";
import { checkProfileName } from "@/lib/profileNames";
import { freeProfileName } from "@/lib/profileState";
import { readTimetableFiles, type UploadError } from "@/lib/upload";
import { DURATION_OUT } from "@/lib/ohmtools/motion";

type Props = {
  open: boolean;
  mode: "new-profile" | "add";
  onOpenChange: (open: boolean) => void;
  profiles: Profile[];
  catalog: Catalog;
  offline: boolean;
  searching: boolean;
  unreachable: boolean;
  target?: Profile;
  onRetry?: () => void;
  // `false`: refused (name taken or profile locked in another tab), the dialog
  // stays open.
  onConfirm: (name: string, sources: TimetableSource[]) => boolean;
};

export function TimetablePickerDialog({
  open,
  mode,
  onOpenChange,
  profiles: allProfiles,
  catalog,
  offline,
  searching,
  unreachable,
  target: activeTarget,
  onRetry,
  onConfirm,
}: Props) {
  const narrow = useStep() === "narrow";
  const [name, setName] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<TimetableSource[]>([]);
  const [empties, setEmpties] = useState<TimetableSource[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<UploadError[]>([]);
  const errorText = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // It stands below everything else.
    errorText.current?.scrollIntoView({ block: "nearest" });
  }, [errors]);
  const [busy, setBusy] = useState(false);
  const [skillOpen, setSkillOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const initialFocus = useInitialFocus(open, nameField);
  const session = useRef(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setName(null);
      setUploaded([]);
      setEmpties([]);
      setPicked(new Set());
      setErrors([]);
      setBusy(false);
      setSkillOpen(false);
      setQuery("");
    }
  }
  // Closed from outside ends what is still loading, as Cancel does.
  useEffect(() => {
    if (!open) session.current++;
  }, [open]);
  const profiles = useWhileOpen(open, allProfiles);
  const target = useWhileOpen(open, activeTarget);

  const warned = useRef(false);
  useEffect(() => {
    if (!open) {
      warned.current = false;
      return;
    }
    if (!offline || warned.current) return;
    warned.current = true;
    toast.warning(m.picker_offline_warning());
  }, [open, offline]);

  // The rows hash every timetable of every profile, so a closed dialog builds
  // none.
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open || !shown) return;
    const done = setTimeout(() => setShown(false), DURATION_OUT);
    return () => clearTimeout(done);
  }, [open, shown]);
  const rows = shown ? libraryRows({ profiles, catalog, uploaded, empties, target }) : [];
  const listed = rows.some((row) => !row.held);
  const blocked = blockedRows(rows, picked);
  const chosen = new Set([...picked].filter((key) => !blocked.has(key)));
  const held = (target?.timetables ?? []).map((timetable) => timetable.name);
  const names = finalNames(rows, chosen, held);
  const heldHashes = new Set(rows.filter((row) => row.held).map((row) => row.hash));

  const nameValue = name ?? freeProfileName(profiles);
  const checkedName = checkProfileName(nameValue, profiles);
  const nameInvalid = mode === "new-profile" && !checkedName.valid;

  const upload = async (files: File[]) => {
    const run = session.current;
    // Else the same message twice in a row would stay silent.
    setErrors([]);
    const result = await readTimetableFiles(files);
    if (run !== session.current) return;
    setErrors(result.errors);
    if (result.sources.length === 0) return;
    const all = [...uploaded, ...result.sources];
    setUploaded(all);
    const fresh = libraryRows({ profiles, catalog, uploaded: all, empties, target });
    const added = result.sources.map((_, i) => uploadKey(uploaded.length + i));
    setPicked(withPicked(fresh, chosen, added));
  };

  const addEmpty = () => {
    const empty: TimetableSource = {
      name: m.timetable_default_name(),
      origin: { kind: "local" },
      subjects: Subjects.empty(),
    };
    setPicked(new Set([...chosen, emptyKey(empties.length)]));
    setEmpties([...empties, empty]);
  };

  const confirm = async () => {
    if (!open || busy || nameInvalid) return;
    const run = session.current;
    setBusy(true);
    const sources: TimetableSource[] = [];
    for (const row of rows) {
      const finalName = names.get(row.key);
      if (finalName === undefined) continue;
      const loaded = await loadRow(row);
      if (run !== session.current) return;
      if (loaded) sources.push({ ...loaded, name: finalName });
      else toast.error(m.catalog_error_fetch({ file: fileOf(row) }));
    }
    setBusy(false);
    // Nothing could be downloaded: no empty profile instead. Nothing picked at all may
    // start one.
    if (sources.length === 0 && (mode === "add" || names.size > 0)) return;
    if (onConfirm(checkedName.name, sources)) close();
  };

  const close = () => {
    session.current++;
    onOpenChange(false);
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={(next) => {
        if (!next) session.current++;
        onOpenChange(next);
      }}
      onCancel={close}
      initialFocus={narrow ? undefined : initialFocus}
      title={mode === "add" ? m.picker_add_title() : m.picker_new_title()}
      description={mode === "add" ? m.picker_add_text() : m.picker_new_text()}
      closeLabel={m.panel_close()}
      backLabel={m.panel_back()}
      page
      className="wrap-anywhere compact:max-w-[min(36rem,calc(100%-2rem))]"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {m.cancel()}
          </Button>
          <Button
            disabled={busy || nameInvalid || (mode === "add" && chosen.size === 0)}
            onClick={() => void confirm()}
          >
            {mode === "add" ? m.picker_confirm() : m.profile_create()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {mode === "new-profile" && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="picker-name">{m.profile_name()}</Label>
            <Input
              ref={nameField}
              id="picker-name"
              value={nameValue}
              {...brokenField("picker-name", checkedName.problem !== null)}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void confirm();
              }}
            />
            <FieldError id={problemId("picker-name")}>{checkedName.problem}</FieldError>
          </div>
        )}

        {unreachable && (
          <div className="flex flex-col items-start gap-2 rounded-lg bg-muted p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <WifiOff className="size-4" />
              {m.picker_unreachable_title()}
            </p>
            <p className="text-xs text-muted-foreground">{m.picker_unreachable_text()}</p>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw data-icon="inline-start" />
                {m.picker_retry()}
              </Button>
            )}
          </div>
        )}

        {listed && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              className="pl-9"
              value={query}
              placeholder={m.picker_search()}
              aria-label={m.picker_search_label()}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}

        {!listed ? (
          <p className="text-sm text-muted-foreground">
            {searching ? m.catalog_loading() : m.picker_none()}
          </p>
        ) : (
          <div className="relative -mx-2 flex max-h-[20rem] flex-col gap-3 overflow-y-auto px-2">
            {sectionsOf(rows, query).map((section) => (
              <section key={section.key} className="flex flex-col">
                {section.title && (
                  <h3 className="pb-1 text-xs text-muted-foreground">{section.title}</h3>
                )}
                <ul className="flex flex-col">
                  {section.rows.map((row) => (
                    <PickerRow
                      key={row.key}
                      row={row}
                      checked={chosen.has(row.key)}
                      blocked={blocked.has(row.key)}
                      inProfile={heldHashes.has(row.hash)}
                      addedAs={names.get(row.key)}
                      onToggle={(checked) =>
                        setPicked((previous) => {
                          const next = new Set(previous);
                          if (checked) next.add(row.key);
                          else next.delete(row.key);
                          return next;
                        })
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <input
            ref={input}
            type="file"
            accept=".timetable"
            multiple
            className="hidden"
            onChange={(event) => {
              const selected = [...(event.target.files ?? [])];
              // Reset so picking the same file again fires `change`.
              event.target.value = "";
              if (selected.length > 0) void upload(selected);
            }}
          />
          <div className="-mx-2.5 flex flex-col">
            <Button variant="ghost" className="justify-start px-2.5" onClick={addEmpty}>
              <FilePlus data-icon="inline-start" />
              {m.picker_empty()}
            </Button>
            <Button
              variant="ghost"
              className="justify-start px-2.5"
              onClick={() => input.current?.click()}
            >
              <Upload data-icon="inline-start" />
              {m.picker_upload()}
            </Button>
            <Button
              variant="ghost"
              className="justify-start px-2.5"
              onClick={() => setSkillOpen(true)}
            >
              <Sparkles data-icon="inline-start" />
              {m.picker_skill()}
            </Button>
          </div>
          {errors.length > 0 && (
            <FieldError ref={errorText}>
              <ul className="flex flex-col gap-1">
                {errors.map((error) => (
                  <li key={error.file + error.message}>
                    {error.file ? `${error.file}: ${error.message}` : error.message}
                    {error.details && (
                      <ul className="list-disc pl-4">
                        {error.details.map((detail, i) => (
                          <li key={i}>{detail}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </FieldError>
          )}
        </div>
      </div>

      <SkillDialog open={skillOpen} onOpenChange={setSkillOpen} />
    </Popup>
  );
}

// The status goes under the name: beside it, German does not fit at 360px.
function PickerRow({
  row,
  checked,
  blocked,
  inProfile,
  addedAs,
  onToggle,
}: {
  row: LibraryRow;
  checked: boolean;
  blocked: boolean;
  inProfile: boolean;
  addedAs: string | undefined;
  onToggle: (checked: boolean) => void;
}) {
  // Not the row's key: a space in a name would end the id.
  const id = useId();
  return (
    <li className="flex items-center gap-3 py-1.5">
      <Checkbox
        id={id}
        checked={checked && !blocked}
        disabled={blocked}
        onCheckedChange={(next) => onToggle(next === true)}
      />
      {/* Not around the checkbox, which dims itself: twice would leave 25 %. */}
      <div className={cn("flex min-w-0 flex-1 flex-col", blocked && "opacity-50")}>
        <Label htmlFor={id} className="text-sm font-medium">
          {row.name}
        </Label>
        <span className="text-xs text-muted-foreground">
          {inProfile ? m.picker_in_profile() : statusOf(row, addedAs)}
        </span>
      </div>
    </li>
  );
}
