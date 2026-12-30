import { FileUp } from "@lucide/solid";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  flush,
  onSettled,
  Show,
} from "solid-js";

import { whileOpen } from "~/components/closing";
import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { readProfile } from "~/lib/files/profile";
import { pickFiles } from "~/lib/import/pick-files";
import { imported } from "~/lib/links/importing";
import { readLink } from "~/lib/links/reading";
import type { Profile } from "~/lib/model/profile";
import { currentStep } from "~/lib/ohmtools/steps";
import { toast } from "~/lib/ohmtools/toasts";
import { created } from "~/lib/profiles/steps";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import groups from "~/lib/texts/groups.json";
import model from "~/lib/texts/model.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

import { createReview, type Review } from "./review";
import { ReviewFields } from "./review-fields";

const text = textsOf({ ...data, ...common });
const sayGroups = textsOf(groups);
const sayModel = textsOf(model);

/** Makes a new profile of a link, in two steps, or of a file, in one. */
export function ImportDialog(props: PopupProps<"import">) {
  const { open, profiles } = useApp();
  const { catalog } = useLater();
  const formId = createUniqueId();
  const fileErrorId = createUniqueId();
  const given = props.popup.link;
  let linkField: HTMLInputElement | undefined;
  let nameField: HTMLInputElement | undefined;

  const [typed, setTyped] = createSignal("");
  /** What of the first step does not do */
  const [refused, setRefused] = createSignal<"link" | "file">();
  const [linked, setLinked] = createSignal(
    given === undefined ? undefined : readLink(given),
  );
  /** Once the dialog is closed it keeps what it showed: the new profile's own name would be taken. */
  const known = whileOpen(props, profiles.all);
  const review = createMemo(() => {
    const now = linked();
    return now && createReview(now, { profiles: known, catalog });
  });
  const [importing, setImporting] = createSignal<Review>();
  /** Whoever goes back and takes another link need not wait for this one. */
  const isImporting = () => !!importing() && importing() === review();

  onSettled(() => catalog.ask());
  let warnedOf: Review | undefined;
  createEffect(
    () => ({
      missingIn:
        props.isOpen && review()?.isMissingOffline() ? review() : undefined,
      warning: text("importOffline"),
    }),
    ({ missingIn, warning }) => {
      if (!missingIn || missingIn === warnedOf) return;
      warnedOf = missingIn;
      toast.warning(warning);
    },
  );

  const readTyped = () => {
    const found = readLink(typed());
    if (!found) return setRefused("link");
    setLinked(found);
    flush();
    nameField?.focus();
  };
  const goBack = () => {
    setLinked(undefined);
    flush();
    linkField?.focus();
  };
  const canGoBack = () => given === undefined && linked() !== undefined;

  /** `false`: another tab has taken the name meanwhile. */
  const add = (profile: Profile) => {
    const done = profiles.apply(created(profile));
    if (!done) {
      toast.error(sayGroups("profileNameTaken"));
      return false;
    }
    open.hide();
    if (done.isStored)
      toast.success(text("importDone", { name: profile.name }));
    else toast(text("changedHereOnly"));
    return true;
  };

  const importFile = async () => {
    const [file] = await pickFiles(".profile");
    if (!props.isOpen) return;
    const profile = readProfile(
      file.name,
      file.text,
      profiles.all().map(({ name }) => name),
      sayGroups("newTimetableName"),
    );
    if (profile) return add(profile);
    // Said anew each time
    setRefused(undefined);
    flush();
    setRefused("file");
  };

  const importLinked = async () => {
    const now = review();
    if (!now?.canImport() || isImporting()) return;
    setImporting(now);
    const { timetables, missing } = await imported(
      now.rows().filter(({ isTicked }) => isTicked),
      catalog.lessonsOf,
      sayGroups("newTimetableName"),
    );
    setImporting((one) => (one === now ? undefined : one));
    // Closed or left for another link meanwhile
    if (!props.isOpen || review() !== now) return;
    const { name } = now.judgedName();
    if (timetables.length && !add({ name, isLocked: false, timetables }))
      return;
    if (missing.length)
      toast.warning(text("importNotImported", { count: missing.length }));
  };

  return (
    <PopupDialog
      page
      open={props.isOpen}
      title={text("importTitle")}
      description={text(linked() ? "importReviewText" : "importText")}
      // A phone's page is one level deeper then.
      onCancel={() =>
        canGoBack() && currentStep() === "narrow" ? goBack() : open.hide()
      }
      footer={
        <>
          <Show
            when={canGoBack()}
            fallback={
              <Button variant="outline" onClick={open.hide}>
                {text("cancel")}
              </Button>
            }
          >
            <Button variant="outline" onClick={goBack}>
              {text("importBack")}
            </Button>
          </Show>
          <Show
            when={review()}
            fallback={
              <Button type="submit" form={formId} disabled={!typed().trim()}>
                {text("next")}
              </Button>
            }
          >
            {(review) => (
              <Button
                type="submit"
                form={formId}
                disabled={!review().canImport() || isImporting()}
              >
                {text("importConfirm")}
              </Button>
            )}
          </Show>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        class="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (linked()) void importLinked();
          else if (typed().trim()) readTyped();
        }}
      >
        <Show
          when={review()}
          keyed
          fallback={
            <>
              <Field class="gap-1.5" invalid={refused() === "link"}>
                <FieldLabel>{text("importLink")}</FieldLabel>
                <Input
                  ref={(input) => (linkField = input)}
                  autocomplete="off"
                  spellcheck={false}
                  placeholder={text("importLinkPlaceholder")}
                  value={typed()}
                  onValueChange={(link) => {
                    setTyped(link);
                    setRefused(undefined);
                  }}
                />
                <Show when={readLink(typed())}>
                  {(found) => (
                    <FieldDescription class="text-xs">
                      {text("importLinkFound", { count: found().length })}
                    </FieldDescription>
                  )}
                </Show>
                <FieldError class="text-xs">
                  {sayModel("noLinkNorProfileFile")}
                </FieldError>
              </Field>
              <Button
                variant="outline"
                class="self-start"
                aria-describedby={
                  refused() === "file" ? fileErrorId : undefined
                }
                onClick={() => void importFile()}
              >
                <FileUp />
                {text("importChooseFile")}
              </Button>
              <Show when={refused() === "file"}>
                <p
                  id={fileErrorId}
                  role="alert"
                  class="-mt-2 text-xs text-destructive"
                >
                  {sayModel("noLinkNorProfileFile")}
                </p>
              </Show>
            </>
          }
        >
          {(review) => (
            <ReviewFields
              review={review}
              isOpen={props.isOpen}
              isImporting={isImporting()}
              nameField={(input) => (nameField = input)}
            />
          )}
        </Show>
      </form>
    </PopupDialog>
  );
}
