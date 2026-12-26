import { ArrowRight, Minus, Plus } from "@lucide/solid";
import { Dynamic, type JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  flush,
  For,
  Show,
} from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { differencesOf, linesOf, titleOf } from "~/lib/differences";
import { timetableIn } from "~/lib/lesson/changes";
import {
  isOpenFor,
  lineOf,
  updateRefused,
  updateTaken,
} from "~/lib/lesson/update";
import type { CatalogFile } from "~/lib/model/catalog";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import { changed } from "~/lib/profiles/held";
import classes from "~/lib/texts/classes.json";
import model from "~/lib/texts/model.json";
import times from "~/lib/texts/time.json";
import timesLate from "~/lib/texts/time-late.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import type { PopupOf } from "~/state/open";

const text = textsOf(classes);
const say = {
  model: textsOf(model),
  time: textsOf({ ...times, ...timesLate }),
};

interface Came {
  file: CatalogFile;
  lessons: Lesson[];
}

/** Says what the catalog's new version of a timetable changes. */
export function UpdatePopup() {
  const popup = useApp().open.popupOf("update");
  return (
    <Show when={popup.last()} keyed>
      {(one) => <UpdateDialog popup={one} isOpen={popup.isOpen()} />}
    </Show>
  );
}

function UpdateDialog(props: { popup: PopupOf<"update">; isOpen: boolean }) {
  const { open, profiles } = useApp();
  const { catalog, notes } = useLater();
  const { about, onStored } = props.popup;

  // Once it is closed it keeps what it showed.
  const profile = createMemo<Profile | undefined>((before) =>
    props.isOpen
      ? profiles.all().find(({ name }) => name === about.profile)
      : before,
  );
  const timetable = () => profile() && timetableIn(profile()!, about.timetable);

  /** `undefined`: another tab has taken or refused it, so its button is gone. The index read again brings the same one. */
  const file = createMemo<CatalogFile | undefined>(
    (before) => {
      const now = timetable();
      if (!props.isOpen || !now) return before;
      const offered = catalog.standOf(now)?.update;
      return offered ?? (before && isOpenFor(now, before) ? before : undefined);
    },
    { equals: (a, b) => a?.path === b?.path && a?.hash === b?.hash },
  );
  const [came, setCame] = createSignal<Came>();
  createEffect(
    () => (props.isOpen ? { file: file() } : undefined),
    (now) => {
      if (!now) return;
      const { file } = now;
      if (!file) {
        open.hide();
        return queueMicrotask(() => onStored?.());
      }
      let isAwaited = true;
      void catalog.lessonsOf(file).then((lessons) => {
        if (!isAwaited) return;
        if (lessons) return setCame({ file, lessons });
        toast.error(text("updateFailed", { file: file.path }));
        open.hide();
      });
      return () => (isAwaited = false);
    },
  );
  /** Those of the version that is offered */
  const loaded = () => (came()?.file === file() ? came() : undefined);
  const differences = createMemo(() => {
    const [now, after] = [timetable(), loaded()];
    return now && after
      ? differencesOf(
          now.entries.map(({ lesson }) => lesson),
          after.lessons,
        )
      : undefined;
  });

  const answer = (change: (profile: Profile) => Profile) => {
    const done = profiles.apply(changed(about.profile, change));
    open.hide();
    return done;
  };
  const reject = ({ file }: Came) => {
    answer(updateRefused(about.timetable, file));
    flush();
    onStored?.();
  };
  const apply = ({ file, lessons }: Came) => {
    const done = answer(updateTaken(about.timetable, file, lessons));
    if (!done) return;
    toast.success(text("updateApplied", { name: about.timetable }));
    notes.follow(done.before.profiles, about.profile);
    flush();
    onStored?.();
  };
  const isDecidable = () => !!loaded() && !profile()?.isLocked;
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("updateTitle", { name: about.timetable })}
      description={text("updateText", { file: file()?.path ?? "" })}
      onCancel={open.hide}
      class="wrap-anywhere compact:w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={open.hide}>
            {text("updateLater")}
          </Button>
          <Button
            variant="outline"
            disabled={!isDecidable()}
            onClick={() => reject(loaded()!)}
          >
            {text("updateReject")}
          </Button>
          <Button disabled={!isDecidable()} onClick={() => apply(loaded()!)}>
            {text("updateApply")}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-3 text-sm">
        <p role="status">
          {differences()
            ? text("updateUnchanged", { count: differences()!.same })
            : text("updateLoading")}
        </p>
        <Part
          icon={Plus}
          title={text("updateNew")}
          all={differences()?.added}
          most={5}
        >
          {(lesson) => (
            <p class="font-mono text-xs">{lineOf(lesson, say.time)}</p>
          )}
        </Part>
        <Part
          icon={ArrowRight}
          title={text("updateChanged")}
          all={differences()?.changed}
          most={10}
        >
          {(change) => (
            <>
              <p class="font-medium">{titleOf(change.after)}</p>
              <For each={linesOf(change, say)}>
                {(line) => (
                  <p class="font-mono text-xs text-muted-foreground">{line}</p>
                )}
              </For>
            </>
          )}
        </Part>
        <Part
          icon={Minus}
          title={text("updateDropped")}
          all={differences()?.removed}
          most={5}
        >
          {(lesson) => (
            <p class="font-mono text-xs">{lineOf(lesson, say.time)}</p>
          )}
        </Part>
      </div>
    </PopupDialog>
  );
}

/** One kind of differences, if there are any */
function Part<One>(props: {
  icon: typeof Plus;
  title: string;
  all: One[] | undefined;
  most: number;
  children: (one: One) => JSX.Element;
}) {
  const id = createUniqueId();
  const all = () => props.all ?? [];
  return (
    <Show when={all().length > 0}>
      <section class="flex flex-col gap-1">
        <h3 id={id} class="text-xs text-muted-foreground">
          {props.title}
        </h3>
        <ul aria-labelledby={id} class="flex flex-col gap-1">
          <For each={all().slice(0, props.most)}>
            {(one) => (
              <li class="flex gap-2">
                <Dynamic
                  component={props.icon}
                  class="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <div class="min-w-0">{props.children(one)}</div>
              </li>
            )}
          </For>
          <Show when={all().length > props.most}>
            <li class="pl-6 text-xs text-muted-foreground">
              {text("updateMore", { count: all().length - props.most })}
            </li>
          </Show>
        </ul>
      </section>
    </Show>
  );
}
