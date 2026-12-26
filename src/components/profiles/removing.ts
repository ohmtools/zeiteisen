import type { Profile } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import { changed } from "~/lib/profiles/held";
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
import { OFFERED_FOR } from "~/state/undo";

const text = textsOf({ ...groups, ...header, ...common });

/** Takes away without a question: the message brings it back, whatever was done or said in between. */
export function useRemoving() {
  const { profiles } = useApp();
  const { notes } = useLater();

  const say = (title: string, before: Profile[], undo: () => boolean) => {
    let isUndone = false;
    toast(title, {
      description: notes.lostSince(before),
      duration: OFFERED_FOR,
      action: {
        label: text("undo"),
        onAction: () => {
          // It can be pressed again while it moves out.
          if (isUndone) return;
          isUndone = true;
          if (!undo()) toast.warning(text("undoRefused"));
        },
      },
    });
  };

  return {
    removeProfile(name: string) {
      const done = profiles.apply(deleted(name, text("defaultProfileName")));
      if (!done) return;
      const { before, after } = done;
      say(
        text("profileDeleted", { name }),
        before.profiles,
        () => !!profiles.apply(undeleted(name, before, after)),
      );
    },
    removeTimetable(profile: string, name: string) {
      const done = profiles.apply(changed(profile, timetableRemoved(name)));
      if (!done) return;
      const before = done.before.profiles;
      const former = before.find((one) => one.name === profile)!;
      say(text("timetableRemoved", { name }), before, () =>
        profiles.changeIn(profile, timetableReturned(name, former)),
      );
    },
  };
}
