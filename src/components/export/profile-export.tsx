import { CalendarDays, Check, FileDown, Link2 } from "@lucide/solid";
import { createMemo, createSignal, onCleanup, Show } from "solid-js";

import { periodOf } from "~/lib/calendar/period";
import { saveFile } from "~/lib/export/save-file";
import { profileFile } from "~/lib/files/saved";
import { filesFor } from "~/lib/links/sending";
import { isTooLong, linkOf } from "~/lib/links/writing";
import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { ownAddressOf } from "~/state/own-address";

import { copyLink } from "./copy-link";
import { exportCalendar } from "./export-calendar";
import { TipButton } from "./tip-button";

const text = textsOf(data);

const SAID_FOR = 2000;
const root = () => new URL(import.meta.env.BASE_URL, location.href).href;

/** Takes the open profile out of the app, a locked one, too. Its link is reckoned as this comes up. */
export function ProfileExport() {
  const { open, profiles, semester } = useApp();
  const { catalog } = useLater();
  const link = createMemo(() => linkOf(profiles.open(), root()));
  const isLong = () => isTooLong(link() ?? "");
  /** Of this link, not of another one that takes its place */
  const [copied, setCopied] = createSignal<string>();
  const isCopied = () => copied() !== undefined && copied() === link();
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  const saveCalendar = () => {
    const profile = profiles.open();
    const dates = semester();
    if (dates)
      void exportCalendar(profile, dates, periodOf(dates, profile.timetables));
    else open.show({ kind: "calendarSpan", about: { profile: profile.name } });
  };

  const shareLink = async () => {
    const profile = profiles.open();
    const timetables = filesFor(
      profile,
      catalog.index(),
      ownAddressOf(catalog) !== null,
    );
    if (timetables.length)
      return open.show({
        kind: "sendFiles",
        about: { profile: profile.name },
        link: link()!,
        timetables,
      });
    const copy = link()!;
    if (!(await copyLink(copy))) return;
    setCopied(copy);
    clearTimeout(timer);
    timer = setTimeout(() => setCopied(undefined), SAID_FOR);
  };

  const saveProfile = () => {
    saveFile(profileFile(profiles.open()));
    toast.success(text("profileSaved"));
  };

  return (
    <div class="flex flex-col gap-2">
      <div
        role="group"
        aria-label={text("export")}
        class="grid grid-cols-3 gap-2"
      >
        <TipButton
          variant="secondary"
          tip={text("exportCalendar")}
          class="font-mono text-xs"
          onClick={saveCalendar}
        >
          <CalendarDays />
          .ics
        </TipButton>
        <TipButton
          variant="secondary"
          tip={text("shareLinkHint")}
          aria-disabled={link() === undefined || isLong() ? "true" : undefined}
          onClick={() => void shareLink()}
        >
          <Show when={isCopied()} fallback={<Link2 />}>
            <Check />
          </Show>
          {text(isCopied() ? "shareLinkCopied" : "shareLink")}
        </TipButton>
        <TipButton
          variant={isLong() ? "default" : "secondary"}
          tip={text("exportProfile")}
          class="font-mono text-xs"
          onClick={saveProfile}
        >
          <FileDown />
          .profile
        </TipButton>
      </div>
      <Show when={isLong()}>
        <p class="text-xs text-muted-foreground">{text("shareLinkTooLong")}</p>
      </Show>
    </div>
  );
}
