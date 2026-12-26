import { FileDown } from "@lucide/solid";
import { createSignal, createUniqueId, For } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { firstPeriod, wrongWithPeriod } from "~/lib/calendar/period";
import { momentNow } from "~/lib/days";
import { saveFile } from "~/lib/export/save-file";
import { timetableFile } from "~/lib/files/saved";
import type { Timetable } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import timeLate from "~/lib/texts/time-late.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { ownAddressOf } from "~/state/own-address";

import { copyLink } from "./copy-link";
import { exportCalendar } from "./export-calendar";
import { TipButton } from "./tip-button";

const text = textsOf(data);
const timeText = textsOf(timeLate);

/** Before a link is copied that alone does not bring all of its timetables */
export function SendFilesDialog(props: PopupProps<"sendFiles">) {
  const { open } = useApp();
  const { catalog } = useLater();
  const save = (timetable: Timetable) => {
    saveFile(timetableFile(timetable));
    toast.success(text("timetableSaved"));
  };
  const copy = () => {
    // The second press of a double one, while the dialog moves out
    if (!props.isOpen) return;
    open.hide();
    void copyLink(props.popup.link);
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("sendFilesTitle")}
      description={text(
        ownAddressOf(catalog) ? "sendFilesOwnCatalogText" : "sendFilesText",
      )}
      onCancel={open.hide}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button onClick={copy}>{text("sendFilesCopyAnyway")}</Button>
        </>
      }
    >
      <ul class="flex max-h-[min(18rem,calc(100dvh-16rem))] flex-col gap-2 overflow-y-auto pr-2 text-sm">
        <For each={props.popup.timetables}>
          {(timetable) => (
            <li class="flex items-center justify-between gap-3">
              <span class="truncate">{timetable.name}</span>
              <TipButton
                variant="secondary"
                tip={text("sendFilesDownload", { name: timetable.name })}
                class="font-mono text-xs"
                onClick={() => save(timetable)}
              >
                <FileDown />
                .timetable
              </TipButton>
            </li>
          )}
        </For>
      </ul>
    </PopupDialog>
  );
}

/** Which days a calendar file covers where no semester dates say it */
export function CalendarSpanDialog(props: PopupProps<"calendarSpan">) {
  const { open, profiles } = useApp();
  const formId = createUniqueId();
  const [period, setPeriod] = createSignal(firstPeriod(momentNow().day));
  const problem = () => wrongWithPeriod(period());
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    // The second press of a double one, while the dialog moves out
    if (!props.isOpen || problem()) return;
    const { about } = props.popup;
    const profile = profiles.all().find(({ name }) => name === about.profile);
    open.hide();
    if (profile) void exportCalendar(profile, null, period());
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={timeText("calendarSpanTitle")}
      description={timeText("calendarSpanText")}
      onCancel={open.hide}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!!problem()}>
            {timeText("calendarSpanConfirm")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        class="grid grid-cols-2 items-start gap-3"
        onSubmit={submit}
      >
        <Field class="gap-1.5">
          <FieldLabel>{timeText("calendarSpanStart")}</FieldLabel>
          <Input
            type="date"
            value={period().from}
            onValueChange={(from) => setPeriod((now) => ({ ...now, from }))}
          />
        </Field>
        <Field class="gap-1.5" invalid={problem() === "endBeforeStart"}>
          <FieldLabel>{timeText("calendarSpanEnd")}</FieldLabel>
          <Input
            type="date"
            value={period().to}
            onValueChange={(to) => setPeriod((now) => ({ ...now, to }))}
          />
          <FieldError role="alert" class="text-xs">
            {problem() === "endBeforeStart"
              ? timeText("calendarSpanInvalid")
              : undefined}
          </FieldError>
        </Field>
      </form>
    </PopupDialog>
  );
}
