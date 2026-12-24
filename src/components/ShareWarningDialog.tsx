import { Download } from "lucide-react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import type { Catalog } from "@/lib/primitives/catalog";
import type { Profile } from "@/lib/primitives/profile";
import { downloadTimetable } from "@/lib/download";
import { timetablesToSend } from "@/lib/export";

type Props = {
  open: boolean;
  profile: Profile;
  catalog: Catalog;
  ownCatalog: boolean;
  onOpenChange: (open: boolean) => void;
  onCopy: () => void;
};

export function ShareWarningDialog({
  open,
  profile,
  catalog,
  ownCatalog,
  onOpenChange,
  onCopy,
}: Props) {
  return (
    <Popup
      kind="question"
      open={open}
      onOpenChange={onOpenChange}
      title={m.share_warning_title()}
      description={ownCatalog ? m.share_warning_own_catalog() : m.share_warning_description()}
      action={m.share_warning_copy()}
      onAction={() => {
        onCopy();
        onOpenChange(false);
      }}
      cancel={m.cancel()}
    >
      <SendList profile={profile} catalog={catalog} ownCatalog={ownCatalog} />
    </Popup>
  );
}

// Hashes every timetable, so it renders only while the dialog shows.
function SendList({
  profile,
  catalog,
  ownCatalog,
}: Pick<Props, "profile" | "catalog" | "ownCatalog">) {
  return (
    <ul className="relative flex max-h-[min(18rem,calc(100dvh-16rem))] flex-col gap-2 overflow-y-auto pr-2 text-sm">
      {timetablesToSend(profile, catalog, ownCatalog).map((timetable) => (
        <li key={timetable.name} className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate">{timetable.name}</span>
          <Button
            variant="secondary"
            size="xs"
            title={m.share_warning_download({ name: timetable.name })}
            onClick={() => {
              downloadTimetable(timetable);
              toast.success(m.toast_timetable_saved());
            }}
          >
            <Download data-icon="inline-start" />
            .timetable
          </Button>
        </li>
      ))}
    </ul>
  );
}
