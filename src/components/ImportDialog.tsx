import { useEffect, useRef, useState } from "react";
import { CircleAlert, CloudDownload, FileUp, Upload, User } from "lucide-react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Catalog } from "@/lib/primitives/catalog";
import { uniqueName, normalizeName } from "@/lib/primitives/name";
import {
  nameTaken,
  parseProfileFile,
  resolveSharedProfile,
  type Profile,
} from "@/lib/primitives/profile";
import { findSubjects, type SubjectsSource } from "@/lib/primitives/subject";
import type { SharedTimetable, TimetableSource } from "@/lib/primitives/timetable";
import { decodeShareInput } from "@/lib/share";
import { readTimetableFiles } from "@/lib/upload";
import { nameProblemText } from "@/lib/names";
import { cleanName } from "@/lib/primitives/name";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profiles: Profile[];
  catalog: Catalog;
  offline: boolean;
  initial?: SharedTimetable[] | null;
  // `false`: refused (name taken in another tab), the dialog stays open.
  onImport: (profile: Profile, unresolved: number) => boolean;
};

type Found = { source: SubjectsSource; local: boolean } | null;

export function ImportDialog({
  open,
  onOpenChange,
  profiles,
  catalog,
  offline,
  initial,
  onImport,
}: Props) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const [pasted, setPasted] = useState<SharedTimetable[] | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [uploaded, setUploaded] = useState<TimetableSource[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const session = useRef(0);

  const shared = pasted ?? initial ?? null;
  const nameValue =
    name ??
    uniqueName(
      profiles.map((profile) => profile.name),
      m.profile_default(),
    );
  const nameClash = nameTaken(profiles, normalizeName(nameValue));
  const nameProblem = nameProblemText(normalizeName(nameValue));
  const nameInvalid = !normalizeName(nameValue) || nameClash || nameProblem !== null;

  const pool: Profile = {
    name: "",
    locked: false,
    timetables: uploaded.map((source) => ({ ...source, rejected: [] })),
  };
  const holders = [...profiles, pool];
  const found: Found[] = (shared ?? []).map(({ hash }) => {
    const [source] = findSubjects(hash, holders, catalog);
    if (!source) return null;
    const local = holders.some((holder) =>
      holder.timetables.some((timetable) => timetable.subjects.hash() === hash),
    );
    return { source, local };
  });
  const included = (i: number) => found[i] !== null && !excluded.has(i);
  const anyIncluded = found.some((_, i) => included(i));
  const missing = found.some((row) => row === null);

  const warned = useRef<SharedTimetable[] | null>(null);
  useEffect(() => {
    if (!open || !shared || !offline || !missing) return;
    if (warned.current === shared) return;
    warned.current = shared;
    toast.warning(m.import_offline_warning());
  }, [open, shared, offline, missing]);

  const reset = () => {
    setText("");
    setFailed(false);
    setPasted(null);
    setName(null);
    setExcluded(new Set());
    setUploaded([]);
    setBusy(false);
    warned.current = null;
    session.current++;
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  const detected = text.trim() ? decodeShareInput(text) : null;

  const acceptLink = () => {
    const next = decodeShareInput(text);
    if (next) {
      setPasted(next);
      setExcluded(new Set());
    }
    setFailed(next === null);
  };

  const acceptFile = async (file: File) => {
    const run = session.current;
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      json = undefined;
    }
    if (run !== session.current) return;
    const profile = parseProfileFile(json, file.name, profiles);
    // Trimmed before it is made unique: "Plan A .profile" must not land on a
    // taken "Plan A".
    const wanted = profile && cleanName(profile.name.trim(), "");
    if (!profile || !wanted) {
      setFailed(true);
      return;
    }
    const name = uniqueName(
      profiles.map((one) => one.name),
      wanted,
    );
    if (onImport({ ...profile, name }, 0)) close();
    else toast.error(m.profile_name_taken());
  };

  const upload = async (files: File[]) => {
    const run = session.current;
    const result = await readTimetableFiles(files);
    if (run !== session.current) return;
    for (const error of result.errors) toast.error(`${error.file}: ${error.message}`);
    if (result.sources.length > 0) setUploaded((previous) => [...previous, ...result.sources]);
  };

  const confirm = async () => {
    if (!shared || nameInvalid || !anyIncluded) return;
    const run = session.current;
    setBusy(true);
    const picked = shared.filter((_, i) => included(i));
    const { profile, unresolved } = await resolveSharedProfile(
      picked,
      normalizeName(nameValue),
      holders,
      catalog,
    );
    if (run !== session.current) return;
    if (onImport(profile, unresolved.length)) close();
    else setBusy(false);
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
      onCancel={close}
      title={m.import_title()}
      description={shared ? m.import_review_text() : m.import_text()}
      closeLabel={m.panel_close()}
      backLabel={m.panel_back()}
      page
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              if (pasted) {
                session.current++;
                setBusy(false);
                setPasted(null);
              } else close();
            }}
          >
            {pasted ? m.import_back() : m.cancel()}
          </Button>
          {shared === null ? (
            <Button disabled={!text.trim()} onClick={acceptLink}>
              {m.import_next()}
            </Button>
          ) : (
            <Button disabled={busy || !anyIncluded || nameInvalid} onClick={() => void confirm()}>
              {m.import_confirm()}
            </Button>
          )}
        </>
      }
    >
      {shared === null ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="import-link">{m.import_link()}</Label>
          <Input
            id="import-link"
            value={text}
            aria-invalid={failed || undefined}
            autoFocus
            placeholder={m.import_link_placeholder()}
            onChange={(event) => {
              setText(event.target.value);
              setFailed(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") acceptLink();
            }}
          />
          <input
            ref={fileInput}
            type="file"
            accept=".profile"
            className="hidden"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              // Reset so picking the same file again fires `change`.
              event.target.value = "";
              if (file) void acceptFile(file);
            }}
          />
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => fileInput.current?.click()}
          >
            <FileUp data-icon="inline-start" />
            {m.import_file()}
          </Button>
          {!failed && detected !== null && (
            <p className="text-xs text-muted-foreground">
              {m.import_detected({ count: detected.length })}
            </p>
          )}
          {failed && <p className="text-sm text-destructive">{m.import_error()}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="import-name">{m.profile_name()}</Label>
            <Input
              id="import-name"
              value={nameValue}
              autoFocus
              aria-invalid={nameClash || nameProblem !== null || undefined}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void confirm();
              }}
            />
            {nameClash && <p className="text-sm text-destructive">{m.profile_name_taken()}</p>}
            {nameProblem && <p className="text-sm text-destructive">{nameProblem}</p>}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{m.import_timetables()}</p>
            {shared.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.import_none()}</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {found.map((row, i) => (
                  <SharedRow
                    key={i}
                    id={`import-${i}`}
                    found={row}
                    checked={included(i)}
                    onToggle={(checked) =>
                      setExcluded((previous) => {
                        const next = new Set(previous);
                        if (checked) next.delete(i);
                        else next.add(i);
                        return next;
                      })
                    }
                  />
                ))}
              </ul>
            )}
            <input
              ref={uploadInput}
              type="file"
              accept=".timetable"
              multiple
              className="hidden"
              onChange={(event) => {
                const selected = [...(event.target.files ?? [])];
                event.target.value = "";
                if (selected.length > 0) void upload(selected);
              }}
            />
            {missing ? (
              <>
                <p className="text-sm text-muted-foreground">{m.import_missing_hint()}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start"
                  onClick={() => uploadInput.current?.click()}
                >
                  <Upload data-icon="inline-start" />
                  {m.import_upload()}
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                className="self-start"
                title={m.import_upload()}
                aria-label={m.import_upload()}
                onClick={() => uploadInput.current?.click()}
              >
                <Upload />
              </Button>
            )}
          </div>
        </div>
      )}
    </Popup>
  );
}

type RowProps = {
  id: string;
  found: Found;
  checked: boolean;
  onToggle: (checked: boolean) => void;
};

function SharedRow({ id, found, checked, onToggle }: RowProps) {
  const { Icon, text } =
    found === null
      ? { Icon: CircleAlert, text: m.import_missing() }
      : found.local
        ? { Icon: User, text: m.import_found_local({ name: found.source.name }) }
        : { Icon: CloudDownload, text: m.import_found_catalog({ name: found.source.name }) };

  return (
    <li className="flex items-center gap-3 py-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={found === null}
        onCheckedChange={(next) => onToggle(next === true)}
      />
      <Label htmlFor={id} className="min-w-0 flex-1">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0">{text}</span>
      </Label>
    </li>
  );
}
