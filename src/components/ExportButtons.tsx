import { lazy, Suspense, useState } from "react";
import { CalendarDays, Check, FileDown, Link2 } from "lucide-react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import { Button } from "@/components/ui/button";
import { ShareWarningDialog } from "@/components/ShareWarningDialog";
import { shareLinkOf, useCopied } from "@/hooks/useShareLink";
import type { Catalog } from "@/lib/primitives/catalog";
import type { SemesterDates } from "@/lib/primitives/meta";
import { lectureRange, type DateRange } from "@/lib/primitives/occurrence";
import type { Profile } from "@/lib/primitives/profile";
import { downloadText, safeFilename } from "@/lib/download";
import { profileFileText, timetablesToSend } from "@/lib/share";
import { subjectLabel } from "@/lib/subjects";
import { limit } from "@/lib/upload";

const ExportDialog = lazy(() =>
  import("@/components/ExportDialog").then((module) => ({ default: module.ExportDialog })),
);

type Props = {
  dates: SemesterDates | null;
  profile: Profile | undefined;
  catalog: Catalog;
  ownCatalog: boolean;
};

function downloadProfile(profile: Profile) {
  downloadText(`${safeFilename(profile.name)}.profile`, profileFileText(profile));
  toast.success(m.toast_json_saved());
}

async function downloadIcs(
  profile: Profile,
  dates: SemesterDates | null,
  range: DateRange,
  lecture: boolean,
) {
  const { icsFile, lectureExportRange, undatedClasses } = await import("@/lib/ics");
  const span = lecture ? lectureExportRange(profile.timetables, range) : range;
  const { file, error } = icsFile(profile.timetables, dates, span, profile.name);
  if (error !== null) {
    toast.error(m.toast_ics_failed());
    return;
  }
  if (file) {
    downloadText(file.filename, file.text, "text/calendar");
    toast.success(m.toast_ics_saved({ count: file.count }));
  } else {
    toast.error(m.toast_ics_empty());
  }
  const undated = [...new Set(undatedClasses(profile.timetables).map(subjectLabel))];
  if (undated.length > 0) {
    toast.warning(m.toast_ics_undated({ count: undated.length }), {
      description: m.toast_ics_undated_hint({ classes: limit(undated).join(", ") }),
    });
  }
}

// In the profile menu, never in the header (user decision): up there they would
// imply global state like the dates, which never leave the device.
export function ExportButtons({ dates, profile, catalog, ownCatalog }: Props) {
  const [copied, copy] = useCopied();
  const share = shareLinkOf(profile);
  const linkBlocked = !share || share.tooLong;
  const [warning, setWarning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportLoaded, setExportLoaded] = useState(false);

  const runExport = (range: DateRange, lecture = false) => {
    if (!profile) return;
    return downloadIcs(profile, dates, range, lecture).catch(() =>
      toast.error(m.toast_ics_failed()),
    );
  };

  const startExport = async () => {
    const range = lectureRange(dates);
    if (range) await runExport(range, true);
    else {
      await import("@/components/ExportDialog");
      setExportLoaded(true);
      setExporting(true);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div aria-label={m.groups_export()} role="group" className="grid grid-cols-3 gap-2">
        <Button
          variant="secondary"
          className="min-w-0 px-2"
          disabled={!profile}
          title={m.groups_export_ics()}
          onClick={() => void startExport().catch(() => toast.error(m.toast_ics_failed()))}
        >
          <CalendarDays data-icon="inline-start" />
          <span className="font-mono text-xs">.ics</span>
        </Button>
        <Button
          variant="secondary"
          className="min-w-0 px-2"
          disabled={linkBlocked}
          title={share?.tooLong ? m.groups_export_link_long() : m.groups_export_link_hint()}
          onClick={() => {
            if (!share || !profile) return;
            if (timetablesToSend(profile, catalog, ownCatalog).length > 0) setWarning(true);
            else copy(share.url);
          }}
        >
          {copied ? <Check data-icon="inline-start" /> : <Link2 data-icon="inline-start" />}
          {copied ? m.groups_export_copied() : m.groups_export_link()}
        </Button>
        <Button
          variant={share?.tooLong ? "default" : "secondary"}
          className="min-w-0 px-2"
          disabled={!profile}
          title={m.groups_export_json()}
          onClick={() => profile && downloadProfile(profile)}
        >
          <FileDown data-icon="inline-start" />
          <span className="font-mono text-xs">.profile</span>
        </Button>
      </div>
      {share?.tooLong && (
        <p className="text-xs text-muted-foreground">{m.groups_export_link_long()}</p>
      )}
      {profile && (
        <ShareWarningDialog
          open={warning}
          profile={profile}
          catalog={catalog}
          ownCatalog={ownCatalog}
          onOpenChange={setWarning}
          onCopy={() => share && copy(share.url)}
        />
      )}
      {exportLoaded && (
        <Suspense fallback={null}>
          <ExportDialog open={exporting} onOpenChange={setExporting} onExport={runExport} />
        </Suspense>
      )}
    </div>
  );
}
