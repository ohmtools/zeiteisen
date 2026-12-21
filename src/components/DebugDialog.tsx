import { useEffect, useState, type ComponentProps } from "react";
import { Bug, Copy } from "lucide-react";
import { m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { debugReport } from "@/lib/debug";
import { toast } from "@/lib/ohmtools/toast";

export function DebugButton(props: Omit<ComponentProps<typeof Button>, "onClick" | "children">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...props} onClick={() => setOpen(true)}>
        <DebugButtonContent />
      </Button>
      <DebugDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function DebugButtonContent() {
  return (
    <>
      <Bug data-icon="inline-start" />
      <span className="truncate">{m.debug_menu()}</span>
    </>
  );
}

export function DebugDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [report, setReport] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setReport(null);
  }
  useEffect(() => {
    if (!open) return;
    let live = true;
    void debugReport().then((text) => {
      if (live) setReport(text);
    });
    return () => {
      live = false;
    };
  }, [open]);

  const copy = () => {
    if (report === null) return;
    // No clipboard outside a secure context.
    if (!navigator.clipboard) {
      toast.error(m.toast_debug_failed());
      return;
    }
    navigator.clipboard.writeText(report).then(
      () => toast.success(m.toast_debug_copied()),
      () => toast.error(m.toast_debug_failed()),
    );
  };

  return (
    <Popup
      kind="dialog"
      open={open}
      onOpenChange={onOpenChange}
      onCancel={() => onOpenChange(false)}
      title={m.debug_title()}
      description={m.debug_text()}
      closeLabel={m.panel_close()}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.close()}
          </Button>
          <Button disabled={report === null} onClick={copy}>
            <Copy data-icon="inline-start" />
            {m.debug_copy()}
          </Button>
        </>
      }
    >
      <Textarea
        readOnly
        aria-label={m.debug_title()}
        value={report ?? m.debug_loading()}
        // iOS zooms in on a focused field under 16px.
        className="h-72 font-mono md:text-xs"
        onFocus={(event) => event.currentTarget.select()}
      />
    </Popup>
  );
}
