import { useState } from "react";
import { getLocale, localized, m } from "@/i18n";
import { Popup } from "@/components/ohmtools/popup";
import { Button } from "@/components/ui/button";
import type { SubjectInformation } from "@/lib/primitives/meta";

export function SubjectInfoDialog({
  info,
  onClose,
}: {
  info: SubjectInformation | null;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(info);
  if (info !== null && info !== shown) setShown(info);
  const number = new Intl.NumberFormat(getLocale());

  return (
    <Popup
      kind="dialog"
      open={info !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onCancel={onClose}
      title={shown ? localized(shown.name) : ""}
      description={shown && `${m.subject_info_code()}: ${shown.code}`}
      closeLabel={m.panel_close()}
      className="wrap-anywhere"
      footer={
        <Button variant="ghost" onClick={onClose}>
          {m.close()}
        </Button>
      }
    >
      {shown && (
        <div className="flex flex-col gap-4 text-sm">
          <section className="flex flex-col gap-1">
            <span className="font-medium">{m.subject_info_sws()}</span>
            <span>{m.subject_info_sws_lecture({ hours: number.format(shown.sws.lecture) })}</span>
            <span>{m.subject_info_sws_exercise({ hours: number.format(shown.sws.exercise) })}</span>
            <span>
              {m.subject_info_sws_laboratory({ hours: number.format(shown.sws.laboratory) })}
            </span>
          </section>
          {shown.lp !== undefined && (
            <section className="flex flex-col gap-1">
              <span className="font-medium">{m.subject_info_lp()}</span>
              <span>{number.format(shown.lp)}</span>
            </section>
          )}
          <section className="flex flex-col gap-1">
            <span className="font-medium">{m.subject_info_description()}</span>
            <span>{localized(shown.description)}</span>
          </section>
          <section className="flex flex-col gap-1">
            <span className="font-medium">{m.subject_info_test()}</span>
            <span>{localized(shown.test)}</span>
          </section>
        </div>
      )}
    </Popup>
  );
}
