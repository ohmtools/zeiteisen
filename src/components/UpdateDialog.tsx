import { useEffect, useRef, useState } from "react";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import type { Catalog } from "@/lib/primitives/catalog";
import { changeLines, classHead } from "@/lib/changes";
import { diffSubjects, type SubjectChange } from "@/lib/primitives/diff";
import {
  catalogUpdate,
  rejectUpdate,
  update,
  type Timetable,
  type TimetableName,
} from "@/lib/primitives/timetable";
import { classLabel } from "@/lib/subjects";
import { limit } from "@/lib/upload";

type Props = {
  timetable: Timetable | null;
  catalog: Catalog;
  locked: boolean;
  onOpenChange: (open: boolean) => void;
  onReplace: (name: TimetableName, next: Timetable) => void;
};

export function UpdateDialog({ timetable, catalog, locked, onOpenChange, onReplace }: Props) {
  const shown = useWhileOpen(timetable !== null, timetable);
  const entry = shown ? catalogUpdate(shown, catalog) : null;
  // The offered file, not the `Catalog` object: every refresh builds a new one,
  // which must not restart the download.
  const offered = entry ? entry.path + "\n" + entry.hash : null;
  const [result, setResult] = useState<{
    timetable: Timetable;
    offered: string | null;
    next: Timetable;
  } | null>(null);
  const next =
    result && result.timetable === shown && (result.offered === offered || offered === null)
      ? result.next
      : null;
  // Read by the download effect without restarting it.
  const latest = useRef({ catalog, onOpenChange, next, entry });
  useEffect(() => {
    latest.current = { catalog, onOpenChange, next, entry };
  });
  const requested = useRef<{ timetable: Timetable; path: string } | null>(null);

  useEffect(() => {
    if (!timetable) return;
    const { entry: offer, next: downloaded } = latest.current;
    if (!offer) {
      if (downloaded) return;
      // Another timetable object: another tab applied or rejected the update.
      // The same one: the catalog went away (offline, ignored).
      if (requested.current?.timetable === timetable) {
        toast.error(m.catalog_error_fetch({ file: requested.current.path }));
      }
      latest.current.onOpenChange(false);
      return;
    }
    requested.current = { timetable, path: offer.path };
    let cancelled = false;
    void update(timetable, latest.current.catalog).then((updated) => {
      if (cancelled) return;
      if (!updated) {
        toast.error(m.catalog_error_fetch({ file: offer.path }));
        latest.current.onOpenChange(false);
        return;
      }
      setResult({ timetable, offered, next: updated });
    });
    return () => {
      cancelled = true;
    };
  }, [timetable, offered]);

  const diff =
    shown && next ? diffSubjects(shown.subjects.toSubjects(), next.subjects.toSubjects()) : null;

  const later = () => onOpenChange(false);

  return (
    <Popup
      kind="dialog"
      open={timetable !== null}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false);
      }}
      onCancel={later}
      title={m.update_title({ name: shown?.name ?? "" })}
      description={entry ? m.update_from_catalog({ file: entry.path }) : ""}
      closeLabel={m.panel_close()}
      // The three German buttons do not fit a dialog's 28rem.
      className="wrap-anywhere compact:max-w-[min(32rem,calc(100%-2rem))]"
      footer={
        <>
          <Button variant="ghost" onClick={later}>
            {m.update_later()}
          </Button>
          <Button
            variant="secondary"
            disabled={locked || diff === null || entry === null}
            onClick={() => {
              if (timetable) onReplace(timetable.name, rejectUpdate(timetable, catalog));
              onOpenChange(false);
            }}
          >
            {m.update_reject()}
          </Button>
          <Button
            disabled={locked || next === null}
            onClick={() => {
              if (!timetable || !next) return;
              onReplace(timetable.name, next);
              toast.success(m.toast_timetable_updated({ name: timetable.name }));
              onOpenChange(false);
            }}
          >
            {m.update_confirm()}
          </Button>
        </>
      }
    >
      {diff === null ? (
        <p className="text-sm text-muted-foreground">{m.update_loading()}</p>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-muted-foreground">{m.update_summary({ count: diff.sameCount })}</p>
          <DiffList
            title={m.update_added()}
            sign="added"
            lines={limit(diff.added.map(classLabel))}
          />
          <ChangeList changes={diff.changed} />
          <DiffList
            title={m.update_removed()}
            sign="removed"
            lines={limit(diff.removed.map(classLabel))}
          />
        </div>
      )}
    </Popup>
  );
}

function DiffList({
  title,
  sign,
  lines,
}: {
  title: string;
  sign: "added" | "removed";
  lines: string[];
}) {
  if (lines.length === 0) return null;
  const Icon = sign === "added" ? Plus : Minus;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {lines.map((line, i) => (
          <li key={i} className="flex items-start gap-2">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="font-mono text-xs">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MAX_CHANGES = 10;

function ChangeList({ changes }: { changes: SubjectChange[] }) {
  if (changes.length === 0) return null;
  const more = changes.length - MAX_CHANGES;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">{m.update_changed()}</p>
      <ul className="flex flex-col gap-1.5">
        {changes.slice(0, MAX_CHANGES).map((change, i) => (
          <li key={i} className="flex items-start gap-2">
            <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{classHead(change.after)}</span>
              {changeLines(change).map((line) => (
                <span key={line} className="font-mono text-xs text-muted-foreground">
                  {line}
                </span>
              ))}
            </span>
          </li>
        ))}
        {more > 0 && (
          <li className="pl-6 text-xs text-muted-foreground">
            {m.upload_error_more({ count: more })}
          </li>
        )}
      </ul>
    </div>
  );
}
