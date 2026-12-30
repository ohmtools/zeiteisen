import { toast } from "~/lib/ohmtools/toasts";
import { changed, type Held } from "~/lib/profiles/held";
import {
  deleted,
  timetableRemoved,
  timetableReturned,
  undeleted,
} from "~/lib/profiles/steps";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { OFFERED_FOR, undoAction } from "~/state/undo";

const text = textsOf({ ...common, ...groups, ...header });

/** Takes away without a question: the message brings it back, whatever was done or said in between. */
export function useRemoving() {
  const { profiles } = useApp();
  const { notes } = useLater();

  const say = (
    title: string,
    { before, isStored }: { before: Held; isStored: boolean },
    undo: () => boolean,
  ) =>
    toast(isStored ? title : text("changedHereOnly"), {
      description: notes.lostSince(before.profiles),
      duration: OFFERED_FOR,
      action: undoAction(undo),
    });

  return {
    removeProfile(name: string) {
      const done = profiles.apply(deleted(name, text("defaultProfileName")));
      if (!done) return;
      const { before, after } = done;
      say(
        text("profileDeleted", { name }),
        done,
        () => !!profiles.apply(undeleted(name, before, after)),
      );
    },
    removeTimetable(profile: string, name: string) {
      const done = profiles.apply(changed(profile, timetableRemoved(name)));
      if (!done) return;
      const former = done.before.profiles.find((one) => one.name === profile)!;
      say(text("timetableRemoved", { name }), done, () =>
        profiles.changeIn(profile, timetableReturned(name, former)),
      );
    },
  };
}
