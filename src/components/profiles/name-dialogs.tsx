import { untrack } from "solid-js";

import { closePopup } from "~/components/closing";
import { focusInGroups, spots } from "~/components/groups/spots";
import type { PopupProps } from "~/components/late-popup";
import { Button } from "~/components/ui/button";
import { numbered, repaired } from "~/lib/model/naming";
import { changed } from "~/lib/profiles/held";
import { judged } from "~/lib/profiles/names";
import { copied, renamed, timetableRenamed } from "~/lib/profiles/steps";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import header from "~/lib/texts/header.json";
import model from "~/lib/texts/model.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

import { NameDialog } from "./name-dialog";
import { useRemoving } from "./removing";

const text = textsOf({ ...groups, ...header, ...common });
const sayModel = textsOf(model);

export function RenameProfileDialog(props: PopupProps<"renameProfile">) {
  const { open, profiles } = useApp();
  const name = () => props.popup.about.profile;
  const others = () =>
    profiles.all().flatMap((one) => (one.name === name() ? [] : [one.name]));
  return (
    <NameDialog
      isOpen={props.isOpen}
      title={text("renameProfileTitle")}
      description={text("renameProfileText")}
      name={name()}
      judge={(typed) =>
        judged(typed, others(), sayModel, { taken: text("profileNameTaken") })
      }
      confirm={text("save")}
      onConfirm={(next) => {
        const now = name();
        open.hide();
        profiles.apply(renamed(now, next));
      }}
    />
  );
}

export function DuplicateProfileDialog(props: PopupProps<"duplicateProfile">) {
  const { open, profiles } = useApp();
  const name = () => props.popup.about.profile;
  const names = () => profiles.all().map((one) => one.name);
  return (
    <NameDialog
      isOpen={props.isOpen}
      title={text("duplicateProfileTitle")}
      description={text("duplicateProfileText")}
      name={untrack(() =>
        numbered(repaired(name()) || text("defaultProfileName"), names()),
      )}
      judge={(typed) =>
        judged(typed, names(), sayModel, { taken: text("profileNameTaken") })
      }
      confirm={text("duplicate")}
      onConfirm={(copy) => {
        const now = name();
        open.hide();
        profiles.apply(copied(now, copy));
      }}
    />
  );
}

export function ManageTimetableDialog(props: PopupProps<"manageTimetable">) {
  const { open, profiles } = useApp();
  const { removeTimetable } = useRemoving();
  const about = () => props.popup.about;
  const others = () =>
    (
      profiles.all().find(({ name }) => name === about().profile)?.timetables ??
      []
    ).flatMap(({ name }) => (name === about().timetable ? [] : [name]));
  return (
    <NameDialog
      isOpen={props.isOpen}
      title={text("manageTimetableTitle")}
      name={about().timetable}
      judge={(typed) =>
        judged(typed, others(), sayModel, {
          taken: text("timetableNameTaken"),
          empty: text("nameEmpty"),
        })
      }
      confirm={text("save")}
      onConfirm={(name) => {
        const { profile, timetable } = about();
        profiles.apply(changed(profile, timetableRenamed(timetable, name)));
        closePopup(open, () => focusInGroups(spots.manage(name)));
      }}
      beside={
        <Button
          variant="ghost"
          class="text-destructive hover:text-destructive compact:mr-auto"
          onClick={() => {
            const { profile, timetable } = about();
            removeTimetable(profile, timetable);
            closePopup(open, focusInGroups);
          }}
        >
          {text("removeTimetable")}
        </Button>
      }
    />
  );
}
