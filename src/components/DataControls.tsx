import { useRef, useState, type ReactNode, type Ref } from "react";
import {
  CalendarDays,
  Download,
  Eraser,
  Globe,
  GraduationCap,
  MapPin,
  Sparkles,
  Trash2,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import {
  CatalogUrlDialog,
  DegreeNamesDialog,
  DeleteDataDialog,
  OwnDegreesDialog,
} from "@/components/DataDialogs";
import { SkillDialog } from "@/components/SkillDialog";
import { Button } from "@/components/ui/button";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import { DEGREE_EXTENSION, type CatalogMode } from "@/lib/primitives/catalog";
import type { Backup, OwnDegreeFile } from "@/lib/primitives/storage";
import { downloadBackup, readBackupFile, restoreBackup } from "@/lib/backup";
import { catchLostFocus } from "@/lib/focus";
import { toast } from "@/lib/ohmtools/toast";

export type DataProps = {
  catalogMode: CatalogMode;
  onCatalogMode: (mode: CatalogMode) => void;
  catalogUrl: string | null;
  defaultCatalogUrl: string;
  onCatalogUrl: (url: string | null) => boolean;
  datesManual: boolean;
  onUploadDates: (file: File) => void;
  onCatalogDates: () => void;
  ownLocations: boolean;
  onUploadLocations: (file: File) => void;
  onCatalogLocations: () => void;
  ownDegrees: OwnDegreeFile[];
  catalogDegrees: readonly string[];
  onReadDegrees: (files: File[]) => Promise<OwnDegreeFile[]>;
  onAddDegrees: (files: OwnDegreeFile[]) => void;
  onRemoveDegrees: (names: string[]) => void;
  profileCount: number;
  current: Backup;
};

export type DataAction = {
  key: string;
  icon: LucideIcon;
  label: string;
  name?: string;
  note?: string;
  disabled?: boolean;
  destructive?: boolean;
  ref?: Ref<HTMLButtonElement>;
  onSelect: () => void;
};

export const CATALOG_MODES: readonly CatalogMode[] = ["ignore", "auto", "freeze"];

export const MODE_OPTION: Record<CatalogMode, () => string> = {
  ignore: m.catalog_mode_ignore_option,
  auto: m.catalog_mode_auto_option,
  freeze: m.catalog_mode_freeze_option,
};

export const MODE_TEXT: Record<CatalogMode, () => string> = {
  ignore: m.catalog_mode_ignore_text,
  auto: m.catalog_mode_auto_text,
  freeze: m.catalog_mode_freeze_text,
};

export function useDataControls({
  catalogMode,
  catalogUrl,
  defaultCatalogUrl,
  onCatalogUrl,
  datesManual,
  onUploadDates,
  onCatalogDates,
  ownLocations,
  onUploadLocations,
  onCatalogLocations,
  ownDegrees,
  catalogDegrees,
  onReadDegrees,
  onAddDegrees,
  onRemoveDegrees,
  profileCount,
  current,
}: DataProps): {
  own: DataAction[];
  ownHint: string | null;
  skill: DataAction;
  catalogUrl: DataAction;
  backup: DataAction[];
  erase: DataAction;
  ownCount: number;
  elements: ReactNode;
  closeDialogs: () => void;
} {
  const ownInput = useRef<HTMLInputElement>(null);
  const picking = useRef<(files: File[]) => void>(() => {});
  const pickOwn = (onFiles: (files: File[]) => void, degrees = false) => {
    const input = ownInput.current;
    if (!input) return;
    picking.current = onFiles;
    input.multiple = degrees;
    input.accept = degrees ? DEGREE_EXTENSION : "application/json,.json";
    input.click();
  };
  const pickOne = (onFile: (file: File) => void) => pickOwn(([file]) => onFile(file));
  const [editingUrl, setEditingUrl] = useState(false);
  const [removingDegrees, setRemovingDegrees] = useState(false);
  const [placing, setPlacing] = useState<OwnDegreeFile[]>([]);
  const pickDegrees = async (files: File[]) => {
    const read = await onReadDegrees(files);
    if (read.length > 0) setPlacing(read);
  };
  const [skillOpen, setSkillOpen] = useState(false);
  const ownCount = ownDegrees.length;
  // Closed for good, not until the next upload.
  if (removingDegrees && ownCount === 0) setRemovingDegrees(false);
  const loadDegrees = useRef<HTMLButtonElement>(null);
  const removeDegrees = (names: string[]) => {
    onRemoveDegrees(names);
    if (names.length < ownCount) return;
    // The row that opened the dialog is gone.
    catchLostFocus(
      () => loadDegrees.current,
      () => loadDegrees.current,
    );
  };
  const ignored = catalogMode === "ignore";
  const anyOwn = datesManual || ownLocations || ownCount > 0;
  const backupInput = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState<Backup | null>(null);
  const shownBackup = useWhileOpen(restoring !== null, restoring);
  const [deleting, setDeleting] = useState(false);

  const pickBackup = async (file: File) => {
    const backup = await readBackupFile(file);
    if (backup) setRestoring(backup);
    else toast.error(m.backup_error());
  };

  const own: DataAction[] = [
    {
      key: "dates",
      icon: CalendarDays,
      ...ownState(datesManual, ignored, m.dates_manual(), m.dates_catalog_again()),
      onSelect: datesManual ? onCatalogDates : () => pickOne(onUploadDates),
    },
    // Also while the catalog is ignored: then, or without dates in it, there was no
    // other way off the own file (user decision, 2026-12-22).
    ...(datesManual
      ? [
          {
            key: "dates-other",
            icon: Upload,
            label: m.own_file_other(),
            name: m.own_file_other_dates(),
            onSelect: () => pickOne(onUploadDates),
          },
        ]
      : []),
    {
      key: "locations",
      icon: MapPin,
      ...ownState(ownLocations, ignored, m.locations_manual(), m.locations_catalog_again()),
      onSelect: ownLocations ? onCatalogLocations : () => pickOne(onUploadLocations),
    },
    ...(ownLocations
      ? [
          {
            key: "locations-other",
            icon: Upload,
            label: m.own_file_other(),
            name: m.own_file_other_locations(),
            onSelect: () => pickOne(onUploadLocations),
          },
        ]
      : []),
    {
      key: "degrees",
      icon: GraduationCap,
      label: ownCount > 0 ? m.degrees_add() : m.degrees_manual(),
      note:
        ownCount === 0
          ? undefined
          : ownCount === 1
            ? m.data_own_file()
            : m.data_own_files({ count: ownCount }),
      ref: loadDegrees,
      onSelect: () => pickOwn((files) => void pickDegrees(files), true),
    },
    ...(ownCount > 0
      ? [
          {
            key: "degrees-manage",
            icon: Trash2,
            label: m.degrees_manage(),
            onSelect: () => setRemovingDegrees(true),
          },
        ]
      : []),
  ];
  const skill: DataAction = {
    key: "skill",
    icon: Sparkles,
    label: m.skill_menu(),
    onSelect: () => setSkillOpen(true),
  };

  const backup: DataAction[] = [
    {
      key: "save",
      icon: Download,
      label: m.backup_save(),
      onSelect: () => downloadBackup(current),
    },
    {
      key: "load",
      icon: Upload,
      label: m.backup_load(),
      onSelect: () => backupInput.current?.click(),
    },
  ];
  const erase: DataAction = {
    key: "delete",
    icon: Eraser,
    label: m.data_delete(),
    destructive: true,
    onSelect: () => setDeleting(true),
  };

  const elements = (
    <>
      <input
        ref={ownInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) picking.current(files);
        }}
      />
      <input
        ref={backupInput}
        type="file"
        accept=".backup"
        className="hidden"
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) void pickBackup(file);
        }}
      />

      <DegreeNamesDialog
        files={placing}
        held={ownDegrees}
        catalog={catalogDegrees}
        onClose={() => setPlacing([])}
        onAdd={onAddDegrees}
      />

      <OwnDegreesDialog
        open={removingDegrees}
        onOpenChange={setRemovingDegrees}
        files={ownDegrees}
        onRemove={removeDegrees}
      />

      <SkillDialog open={skillOpen} onOpenChange={setSkillOpen} />

      <CatalogUrlDialog
        open={editingUrl}
        onOpenChange={setEditingUrl}
        url={catalogUrl}
        defaultUrl={defaultCatalogUrl}
        onSave={onCatalogUrl}
      />

      <Popup
        kind="question"
        open={restoring !== null}
        onOpenChange={(open) => {
          if (!open) setRestoring(null);
        }}
        title={m.backup_restore_title()}
        description={m.backup_restore_text({
          current: profileCount,
          count: shownBackup?.profiles.length ?? 0,
        })}
        action={m.backup_restore_confirm()}
        destructive
        onAction={() => {
          if (!restoring || restoreBackup(restoring)) return;
          toast.error(m.backup_restore_refused());
          setRestoring(null);
        }}
        cancel={m.cancel()}
      >
        <Button variant="secondary" onClick={() => downloadBackup(current)}>
          <Download data-icon="inline-start" />
          {m.backup_save_first()}
        </Button>
      </Popup>

      <DeleteDataDialog open={deleting} onOpenChange={setDeleting} current={current} />
    </>
  );

  return {
    own,
    ownHint: anyOwn ? m.data_own_hint() : null,
    catalogUrl: {
      key: "catalog-url",
      icon: Globe,
      label: m.catalog_url(),
      note: catalogUrl !== null ? m.catalog_url_custom() : undefined,
      onSelect: () => setEditingUrl(true),
    },
    skill,
    backup,
    erase,
    ownCount: (datesManual ? 1 : 0) + (ownLocations ? 1 : 0) + ownCount,
    elements,
    closeDialogs: () => {
      setEditingUrl(false);
      setRemovingDegrees(false);
      setPlacing([]);
      setSkillOpen(false);
      setRestoring(null);
      setDeleting(false);
    },
  };
}

function ownState(
  own: boolean,
  ignored: boolean,
  load: string,
  back: string,
): Pick<DataAction, "label" | "note" | "disabled"> {
  return {
    label: own ? back : load,
    note: own ? m.data_own_file() : undefined,
    disabled: own && ignored,
  };
}
